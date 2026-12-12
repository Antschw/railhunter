package fr.schwager.apps.railhunter.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anySet;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import fr.schwager.apps.railhunter.coverage.RegionIndex;
import fr.schwager.apps.railhunter.entity.Network;
import fr.schwager.apps.railhunter.entity.RailTrip;
import fr.schwager.apps.railhunter.entity.TrainType;
import fr.schwager.apps.railhunter.exception.RailhunterException;
import fr.schwager.apps.railhunter.exception.RailhunterException.Reason;
import fr.schwager.apps.railhunter.repository.RailTripRepository;
import fr.schwager.module.directory.DirectoryUser;
import fr.schwager.module.directory.UserDirectory;
import fr.schwager.module.identity.CallerIdentity;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class LeaderboardServiceTest {

  @Mock RailTripRepository tripRepository;
  @Mock UserDirectory userDirectory;
  @Mock CallerIdentity callerIdentity;

  private final Map<UUID, String> displayNames = new HashMap<>();
  private MutableClock clock;
  private LeaderboardService service;

  @BeforeEach
  void setUp() {
    clock = new MutableClock(Instant.parse("2026-01-01T00:00:00Z"));
    service =
        new LeaderboardService(
            tripRepository,
            userDirectory,
            callerIdentity,
            new RegionIndex(new ObjectMapper()),
            clock);
  }

  @Test
  @DisplayName("The leaderboard ranks by unique kilometres then total kilometres, descending")
  void leaderboard_ranks_by_unique_then_total_km() {
    var alice = user("Alice");
    var bob = user("Bob");
    var carol = user("Carol");
    when(callerIdentity.id()).thenReturn(alice);
    when(tripRepository.listByNetwork(Network.NATIONAL))
        .thenReturn(
            List.of(
                trip(alice, 500, 2.0, 48.0, 2.06, 48.0),
                trip(bob, 400, 2.0, 48.0, 2.02, 48.0),
                trip(bob, 100, 2.0, 48.0, 2.02, 48.0),
                trip(carol, 450, 3.0, 47.0, 3.03, 47.0)));
    directory(alice, bob, carol);

    var response = service.leaderboard(Network.NATIONAL);

    assertThat(response.network()).isEqualTo(Network.NATIONAL);
    assertThat(response.travellers()).isEqualTo(3);
    assertThat(response.entries()).hasSize(3);
    assertThat(response.entries().stream().map(e -> e.userId())).containsExactly(alice, carol, bob);
    assertThat(response.entries().stream().map(e -> e.rank())).containsExactly(1, 2, 3);
    assertThat(response.currentUserRank()).isEqualTo(1);
    assertThat(response.entries().getFirst().currentUser()).isTrue();
    assertThat(response.entries().get(1).currentUser()).isFalse();
  }

  @Test
  @DisplayName("Ties on kilometres are broken by display name")
  void leaderboard_breaks_ties_by_display_name() {
    var bob = user("Bob");
    var alice = user("Alice");
    when(callerIdentity.id()).thenReturn(alice);
    when(tripRepository.listByNetwork(Network.NATIONAL))
        .thenReturn(
            List.of(
                trip(bob, 100, 2.0, 47.0, 2.01, 47.0), trip(alice, 100, 3.0, 47.0, 3.01, 47.0)));
    directory(alice, bob);

    var response = service.leaderboard(Network.NATIONAL);

    assertThat(response.entries().stream().map(e -> e.displayName()))
        .containsExactly("Alice", "Bob");
  }

  @Test
  @DisplayName("The most frequent train type wins, ties broken by enum order")
  void leaderboard_picks_top_train_type() {
    var alice = user("Alice");
    when(callerIdentity.id()).thenReturn(alice);
    var tgv = trip(alice, 100, 2.0, 48.0, 2.01, 48.0);
    tgv.trainType = TrainType.TGV;
    var ter = trip(alice, 100, 3.0, 47.0, 3.01, 47.0);
    ter.trainType = TrainType.TER;
    when(tripRepository.listByNetwork(Network.NATIONAL)).thenReturn(List.of(tgv, ter));
    directory(alice);

    var response = service.leaderboard(Network.NATIONAL);

    assertThat(response.entries().getFirst().topTrainType()).isEqualTo(TrainType.TGV);
  }

  @Test
  @DisplayName("Only the top ten are returned and the caller's rank is computed over everyone")
  void leaderboard_returns_top_ten_and_caller_rank_twelfth() {
    var caller = user("Caller");
    List<UUID> users = new ArrayList<>();
    List<RailTrip> trips = new ArrayList<>();
    for (int i = 0; i < 11; i++) {
      var other = user("Traveller" + i);
      users.add(other);
      trips.add(trip(other, 100, 2.0, 48.0, 2.0 + 0.01 * (i + 1), 48.0));
    }
    users.add(caller);
    trips.add(trip(caller, 50, 2.0, 48.0, 2.001, 48.0));
    when(callerIdentity.id()).thenReturn(caller);
    when(tripRepository.listByNetwork(Network.NATIONAL)).thenReturn(trips);
    directory(users.toArray(new UUID[0]));

    var response = service.leaderboard(Network.NATIONAL);

    assertThat(response.entries()).hasSize(10);
    assertThat(response.entries()).allMatch(e -> !e.currentUser());
    assertThat(response.entries().stream().map(e -> e.rank()))
        .containsExactly(1, 2, 3, 4, 5, 6, 7, 8, 9, 10);
    assertThat(response.currentUserRank()).isEqualTo(12);
    assertThat(response.travellers()).isEqualTo(12);
  }

  @Test
  @DisplayName("An account absent from the directory is skipped")
  void leaderboard_skips_accounts_missing_from_the_directory() {
    var alice = user("Alice");
    var ghost = UUID.randomUUID();
    when(callerIdentity.id()).thenReturn(alice);
    when(tripRepository.listByNetwork(Network.NATIONAL))
        .thenReturn(
            List.of(
                trip(alice, 100, 2.0, 48.0, 2.01, 48.0), trip(ghost, 900, 3.0, 47.0, 3.09, 47.0)));
    when(userDirectory.findAll(anySet()))
        .thenReturn(Map.of(alice, new DirectoryUser(alice, "Alice", false)));

    var response = service.leaderboard(Network.NATIONAL);

    assertThat(response.travellers()).isEqualTo(1);
    assertThat(response.entries()).hasSize(1);
    assertThat(response.entries().getFirst().userId()).isEqualTo(alice);
  }

  @Test
  @DisplayName("The ranking is cached for sixty seconds and recomputed after expiry")
  void leaderboard_caches_the_ranking_for_sixty_seconds() {
    var alice = user("Alice");
    when(callerIdentity.id()).thenReturn(alice);
    when(tripRepository.listByNetwork(Network.NATIONAL))
        .thenReturn(List.of(trip(alice, 100, 2.0, 48.0, 2.01, 48.0)));
    directory(alice);

    service.leaderboard(Network.NATIONAL);
    service.leaderboard(Network.NATIONAL);
    verify(tripRepository, times(1)).listByNetwork(Network.NATIONAL);

    clock.advance(Duration.ofSeconds(61));
    service.leaderboard(Network.NATIONAL);
    verify(tripRepository, times(2)).listByNetwork(Network.NATIONAL);
  }

  @Test
  @DisplayName("A caller without any journey on the network gets a null rank")
  void leaderboard_returns_null_rank_without_journeys() {
    var alice = user("Alice");
    var bob = user("Bob");
    when(callerIdentity.id()).thenReturn(alice);
    when(tripRepository.listByNetwork(Network.NATIONAL))
        .thenReturn(List.of(trip(bob, 100, 2.0, 48.0, 2.01, 48.0)));
    directory(alice, bob);

    var response = service.leaderboard(Network.NATIONAL);

    assertThat(response.currentUserRank()).isNull();
    assertThat(response.entries()).hasSize(1);
    assertThat(response.entries().getFirst().currentUser()).isFalse();
  }

  @Test
  @DisplayName("Regions are zero on Ile-de-France and lines are zero on the national network")
  void leaderboard_zeroes_regions_on_idf_and_lines_on_national() {
    var alice = user("Alice");
    when(callerIdentity.id()).thenReturn(alice);
    var national = trip(alice, 100, 2.35, 48.85, 4.85, 45.76);
    national.lineCode = "RER A";
    var idf = trip(alice, 10, 2.35, 48.85, 2.4, 48.8);
    idf.network = Network.IDF;
    idf.trainType = TrainType.METRO;
    idf.lineCode = "M1";
    when(tripRepository.listByNetwork(Network.NATIONAL)).thenReturn(List.of(national));
    when(tripRepository.listByNetwork(Network.IDF)).thenReturn(List.of(idf));
    directory(alice);

    var nationalResponse = service.leaderboard(Network.NATIONAL);
    var idfResponse = service.leaderboard(Network.IDF);

    // The straight Paris-Lyon path crosses Ile-de-France, Centre-Val de Loire,
    // Bourgogne-Franche-Comte and Auvergne-Rhone-Alpes.
    assertThat(nationalResponse.entries().getFirst().regions()).isEqualTo(4);
    assertThat(nationalResponse.entries().getFirst().lines()).isZero();
    assertThat(idfResponse.entries().getFirst().regions()).isZero();
    assertThat(idfResponse.entries().getFirst().lines()).isEqualTo(1);
  }

  @Test
  @DisplayName("A comparison with an account without journeys on the network is refused")
  void comparison_refuses_a_traveller_without_journeys() {
    var alice = user("Alice");
    var bob = user("Bob");
    when(callerIdentity.id()).thenReturn(alice);
    when(tripRepository.listByNetwork(Network.NATIONAL))
        .thenReturn(List.of(trip(alice, 100, 2.0, 48.0, 2.01, 48.0)));
    when(userDirectory.findAll(anySet()))
        .thenReturn(Map.of(bob, new DirectoryUser(bob, "Bob", false)));

    assertThatThrownBy(() -> service.comparison(bob, Network.NATIONAL))
        .isInstanceOfSatisfying(
            RailhunterException.class,
            e -> assertThat(e.reason()).isEqualTo(Reason.TRAVELLER_NOT_FOUND));
  }

  @Test
  @DisplayName("A comparison with an account unknown to the directory is refused")
  void comparison_refuses_a_traveller_unknown_to_the_directory() {
    var alice = user("Alice");
    var ghost = UUID.randomUUID();
    when(callerIdentity.id()).thenReturn(alice);
    when(tripRepository.listByNetwork(Network.NATIONAL))
        .thenReturn(
            List.of(
                trip(alice, 100, 2.0, 48.0, 2.01, 48.0), trip(ghost, 100, 3.0, 47.0, 3.01, 47.0)));
    when(userDirectory.findAll(anySet())).thenReturn(Map.of());

    assertThatThrownBy(() -> service.comparison(ghost, Network.NATIONAL))
        .isInstanceOfSatisfying(
            RailhunterException.class,
            e -> assertThat(e.reason()).isEqualTo(Reason.TRAVELLER_NOT_FOUND));
  }

  @Test
  @DisplayName("Comparing with oneself is allowed and fully common")
  void comparison_with_oneself_is_fully_common() {
    var alice = user("Alice");
    when(callerIdentity.id()).thenReturn(alice);
    when(tripRepository.listByNetwork(Network.NATIONAL))
        .thenReturn(List.of(trip(alice, 100, 2.0, 48.0, 2.02, 48.0)));
    when(userDirectory.findAll(anySet()))
        .thenReturn(Map.of(alice, new DirectoryUser(alice, "Alice", true)));

    var response = service.comparison(alice, Network.NATIONAL);

    assertThat(response.network()).isEqualTo(Network.NATIONAL);
    assertThat(response.other().userId()).isEqualTo(alice);
    assertThat(response.other().displayName()).isEqualTo("Alice");
    assertThat(response.commonKm()).isPositive();
    assertThat(response.callerOnlyKm()).isZero();
    assertThat(response.otherOnlyKm()).isZero();
    assertThat(response.overlapPercent()).isEqualTo(100.0);
  }

  @Test
  @DisplayName("A comparison splits kilometres and regions between both travellers")
  void comparison_computes_common_and_exclusive_figures() {
    var alice = user("Alice");
    var bob = user("Bob");
    when(callerIdentity.id()).thenReturn(alice);
    var aliceTrip = trip(alice, 200, 2.0, 48.0, 2.02, 48.0);
    aliceTrip.fromName = "Paris";
    aliceTrip.toName = "Orleans";
    var bobTrip = trip(bob, 200, 2.01, 48.0, 4.85, 45.76);
    bobTrip.fromName = "Paris";
    bobTrip.toName = "Lyon Part-Dieu";
    when(tripRepository.listByNetwork(Network.NATIONAL)).thenReturn(List.of(aliceTrip, bobTrip));
    when(userDirectory.findAll(anySet()))
        .thenReturn(
            Map.of(
                alice, new DirectoryUser(alice, "Alice", false),
                bob, new DirectoryUser(bob, "Bob", false)));

    var response = service.comparison(bob, Network.NATIONAL);

    assertThat(response.commonKm()).isPositive();
    assertThat(response.callerOnlyKm()).isPositive();
    assertThat(response.otherOnlyKm()).isPositive();
    assertThat(response.overlapPercent()).isGreaterThan(0).isLessThan(100);
    // Alice stays in Centre-Val de Loire; Bob's Paris-Lyon path adds Bourgogne-Franche-Comte and
    // Auvergne-Rhone-Alpes on top of it.
    assertThat(response.commonRegions()).isEqualTo(1);
    assertThat(response.callerOnlyRegions()).isZero();
    assertThat(response.otherOnlyRegions()).isEqualTo(2);
    assertThat(response.commonLines()).isZero();
    assertThat(response.callerOnlyLines()).isZero();
    assertThat(response.otherOnlyLines()).isZero();
  }

  private UUID user(String displayName) {
    var id = UUID.randomUUID();
    displayNames.put(id, displayName);
    return id;
  }

  private void directory(UUID... users) {
    Map<UUID, DirectoryUser> directory = new HashMap<>();
    for (var id : users) {
      directory.put(id, new DirectoryUser(id, displayNames.get(id), true));
    }
    when(userDirectory.findAll(anySet())).thenReturn(directory);
  }

  private static RailTrip trip(UUID userId, double distanceKm, double... lonLat) {
    var trip = new RailTrip();
    trip.id = UUID.randomUUID();
    trip.userId = userId;
    trip.network = Network.NATIONAL;
    trip.fromId = "A";
    trip.fromName = "A";
    trip.toId = "B";
    trip.toName = "B";
    trip.trainType = TrainType.TER;
    trip.distanceKm = distanceKm;
    List<List<Double>> path = new ArrayList<>();
    for (int i = 0; i < lonLat.length; i += 2) {
      path.add(List.of(lonLat[i], lonLat[i + 1]));
    }
    trip.path = path;
    return trip;
  }

  private static final class MutableClock extends Clock {

    private Instant instant;

    MutableClock(Instant instant) {
      this.instant = instant;
    }

    void advance(Duration duration) {
      instant = instant.plus(duration);
    }

    @Override
    public Instant instant() {
      return instant;
    }

    @Override
    public ZoneId getZone() {
      return ZoneOffset.UTC;
    }

    @Override
    public Clock withZone(ZoneId zone) {
      return this;
    }
  }
}
