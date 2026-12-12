package fr.schwager.apps.railhunter.service;

import fr.schwager.apps.railhunter.coverage.CoverageCalculator;
import fr.schwager.apps.railhunter.coverage.RegionCode;
import fr.schwager.apps.railhunter.coverage.RegionIndex;
import fr.schwager.apps.railhunter.dto.ComparisonResponse;
import fr.schwager.apps.railhunter.dto.ComparisonResponse.OtherTraveller;
import fr.schwager.apps.railhunter.dto.LeaderboardEntry;
import fr.schwager.apps.railhunter.dto.LeaderboardResponse;
import fr.schwager.apps.railhunter.entity.Network;
import fr.schwager.apps.railhunter.entity.RailTrip;
import fr.schwager.apps.railhunter.entity.TrainType;
import fr.schwager.apps.railhunter.exception.RailhunterException;
import fr.schwager.apps.railhunter.exception.RailhunterException.Reason;
import fr.schwager.apps.railhunter.repository.RailTripRepository;
import fr.schwager.module.directory.DirectoryUser;
import fr.schwager.module.directory.UserDirectory;
import fr.schwager.module.identity.CallerIdentity;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Leaderboard and traveller comparison, computed from the journeys of every account on one network.
 *
 * <p>Only aggregates reach a response: never a journey, a date, a station, a region name or a line
 * name of another traveller. The ranking of a network is cached for sixty seconds; the caller's
 * flag and rank are applied after the cache, per request. Accounts absent from the directory are
 * skipped and no e-mail is ever read.
 */
@ApplicationScoped
public class LeaderboardService {

  private static final Logger LOG = LoggerFactory.getLogger(LeaderboardService.class);
  private static final Duration CACHE_TTL = Duration.ofSeconds(60);
  private static final int TOP = 10;

  private final RailTripRepository tripRepository;
  private final UserDirectory userDirectory;
  private final CallerIdentity callerIdentity;
  private final RegionIndex regionIndex;
  private final Clock clock;
  private final Map<Network, CachedRanking> cache = new EnumMap<>(Network.class);
  private final Object lock = new Object();

  /**
   * Creates the service with the system clock.
   *
   * @param tripRepository the journeys
   * @param userDirectory the hub directory giving the display names
   * @param callerIdentity the port giving the identity of the account making the current request
   * @param regionIndex the exported regions grid and station table
   */
  @Inject
  public LeaderboardService(
      RailTripRepository tripRepository,
      UserDirectory userDirectory,
      CallerIdentity callerIdentity,
      RegionIndex regionIndex) {
    this(tripRepository, userDirectory, callerIdentity, regionIndex, Clock.systemUTC());
  }

  LeaderboardService(
      RailTripRepository tripRepository,
      UserDirectory userDirectory,
      CallerIdentity callerIdentity,
      RegionIndex regionIndex,
      Clock clock) {
    this.tripRepository = tripRepository;
    this.userDirectory = userDirectory;
    this.callerIdentity = callerIdentity;
    this.regionIndex = regionIndex;
    this.clock = clock;
  }

  /**
   * Builds the leaderboard of a network: the ten best travellers and the rank of the caller.
   *
   * @param network the network
   * @return the leaderboard
   */
  public LeaderboardResponse leaderboard(Network network) {
    var ranked = ranking(network);
    var callerId = callerIdentity.id();
    List<LeaderboardEntry> entries = new ArrayList<>();
    var limit = Math.min(TOP, ranked.size());
    for (int i = 0; i < limit; i++) {
      var traveller = ranked.get(i);
      entries.add(
          new LeaderboardEntry(
              i + 1,
              traveller.userId(),
              traveller.displayName(),
              traveller.hasAvatar(),
              traveller.userId().equals(callerId),
              traveller.totalKm(),
              traveller.uniqueKm(),
              traveller.networkPercent(),
              traveller.trips(),
              traveller.regions(),
              traveller.lines(),
              traveller.topTrainType()));
    }
    Integer currentUserRank = null;
    for (int i = 0; i < ranked.size(); i++) {
      if (ranked.get(i).userId().equals(callerId)) {
        currentUserRank = i + 1;
        break;
      }
    }
    return new LeaderboardResponse(network, entries, currentUserRank, ranked.size());
  }

  /**
   * Compares the caller with another traveller on a network.
   *
   * @param otherUserId the other traveller
   * @param network the network
   * @return the comparison figures
   * @throws RailhunterException with {@link Reason#TRAVELLER_NOT_FOUND} when the other account has
   *     no journey on the network or is unknown to the directory
   */
  public ComparisonResponse comparison(UUID otherUserId, Network network) {
    var callerId = callerIdentity.id();
    var byUser = groupByUser(tripRepository.listByNetwork(network));
    var callerTrips = byUser.getOrDefault(callerId, List.<RailTrip>of());
    var otherTrips = byUser.getOrDefault(otherUserId, List.<RailTrip>of());
    var other = userDirectory.findAll(Set.of(otherUserId)).get(otherUserId);
    if (other == null || otherTrips.isEmpty()) {
      LOG.debug("Comparison refused, traveller {} not found on {}", otherUserId, network);
      throw new RailhunterException(Reason.TRAVELLER_NOT_FOUND);
    }
    var comparison =
        CoverageCalculator.compare(
            CoverageCalculator.of(callerTrips, network),
            CoverageCalculator.of(otherTrips, network));
    var callerRegions = regionsOf(callerTrips);
    var otherRegions = regionsOf(otherTrips);
    var callerLines = lineCodesOf(callerTrips);
    var otherLines = lineCodesOf(otherTrips);
    return new ComparisonResponse(
        network,
        new OtherTraveller(otherUserId, other.displayName()),
        comparison.commonKm(),
        comparison.callerOnlyKm(),
        comparison.otherOnlyKm(),
        comparison.overlapPercent(),
        countIntersection(callerRegions, otherRegions),
        callerRegions.size() - countIntersection(callerRegions, otherRegions),
        otherRegions.size() - countIntersection(callerRegions, otherRegions),
        countIntersection(callerLines, otherLines),
        callerLines.size() - countIntersection(callerLines, otherLines),
        otherLines.size() - countIntersection(callerLines, otherLines));
  }

  private List<RankedTraveller> ranking(Network network) {
    synchronized (lock) {
      var now = clock.instant();
      var cached = cache.get(network);
      if (cached != null && now.isBefore(cached.fetchedAt().plus(CACHE_TTL))) {
        return cached.travellers();
      }
      var computed = computeRanking(network);
      cache.put(network, new CachedRanking(now, computed));
      return computed;
    }
  }

  private List<RankedTraveller> computeRanking(Network network) {
    var byUser = groupByUser(tripRepository.listByNetwork(network));
    Map<UUID, DirectoryUser> names = userDirectory.findAll(byUser.keySet());
    List<RankedTraveller> travellers = new ArrayList<>();
    for (var entry : byUser.entrySet()) {
      var user = names.get(entry.getKey());
      if (user == null) {
        LOG.debug("Skipping account {} absent from the directory", entry.getKey());
        continue;
      }
      var trips = entry.getValue();
      var totalKm = 0.0;
      for (var trip : trips) {
        totalKm += trip.distanceKm;
      }
      var uniqueKm = CoverageCalculator.of(trips, network).uniqueKm();
      travellers.add(
          new RankedTraveller(
              user.id(),
              user.displayName(),
              user.hasAvatar(),
              jsRound(totalKm * 10) / 10,
              uniqueKm,
              networkPercent(uniqueKm, network),
              trips.size(),
              network == Network.IDF ? 0 : regionsOf(trips).size(),
              network == Network.NATIONAL ? 0 : lineCodesOf(trips).size(),
              topTrainType(trips)));
    }
    travellers.sort(
        Comparator.comparingDouble(RankedTraveller::uniqueKm)
            .reversed()
            .thenComparing(Comparator.comparingDouble(RankedTraveller::totalKm).reversed())
            .thenComparing(RankedTraveller::displayName));
    return List.copyOf(travellers);
  }

  private static double networkPercent(double uniqueKm, Network network) {
    return Math.min(100, jsRound(uniqueKm / network.totalKm() * 1000) / 10);
  }

  private static TrainType topTrainType(List<RailTrip> trips) {
    Map<TrainType, Integer> counts = new EnumMap<>(TrainType.class);
    for (var trip : trips) {
      counts.merge(trip.trainType, 1, Integer::sum);
    }
    TrainType top = TrainType.TGV;
    var topCount = 0;
    for (var type : TrainType.values()) {
      var count = counts.getOrDefault(type, 0);
      if (count > topCount) {
        top = type;
        topCount = count;
      }
    }
    return top;
  }

  private Set<RegionCode> regionsOf(List<RailTrip> trips) {
    Set<RegionCode> regions = EnumSet.noneOf(RegionCode.class);
    for (var trip : trips) {
      regions.addAll(regionIndex.regionsOf(trip));
    }
    return regions;
  }

  private static Set<String> lineCodesOf(List<RailTrip> trips) {
    Set<String> lines = new HashSet<>();
    for (var trip : trips) {
      if (trip.lineCode != null) {
        lines.add(trip.lineCode);
      }
    }
    return lines;
  }

  private static Map<UUID, List<RailTrip>> groupByUser(List<RailTrip> trips) {
    Map<UUID, List<RailTrip>> byUser = new HashMap<>();
    for (var trip : trips) {
      byUser.computeIfAbsent(trip.userId, id -> new ArrayList<>()).add(trip);
    }
    return byUser;
  }

  private static int countIntersection(Set<?> a, Set<?> b) {
    var count = 0;
    for (var item : a) {
      if (b.contains(item)) {
        count++;
      }
    }
    return count;
  }

  private static double jsRound(double x) {
    return Math.floor(x + 0.5);
  }

  private record RankedTraveller(
      UUID userId,
      String displayName,
      boolean hasAvatar,
      double totalKm,
      double uniqueKm,
      double networkPercent,
      int trips,
      int regions,
      int lines,
      TrainType topTrainType) {}

  private record CachedRanking(Instant fetchedAt, List<RankedTraveller> travellers) {}
}
