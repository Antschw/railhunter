package fr.schwager.apps.railhunter.service;

import fr.schwager.apps.railhunter.dto.TripRequest;
import fr.schwager.apps.railhunter.dto.TripResponse;
import fr.schwager.apps.railhunter.entity.Network;
import fr.schwager.apps.railhunter.entity.RailTrip;
import fr.schwager.apps.railhunter.exception.RailhunterException;
import fr.schwager.apps.railhunter.exception.RailhunterException.Reason;
import fr.schwager.apps.railhunter.repository.RailTripRepository;
import fr.schwager.apps.railhunter.routing.RoutePlanner;
import fr.schwager.apps.railhunter.routing.RoutePlanner.PlannedRoute;
import fr.schwager.apps.railhunter.routing.RoutePlanner.RouteRequest;
import fr.schwager.module.identity.CallerIdentity;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.transaction.Transactional;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Manages the journeys owned by the authenticated caller.
 *
 * <p>Ownership is always derived from {@link CallerIdentity}: a journey that does not exist or
 * belongs to another account fails with {@link Reason#TRIP_NOT_FOUND}.
 */
@ApplicationScoped
public class TripService {

  private static final Logger LOG = LoggerFactory.getLogger(TripService.class);

  private final RailTripRepository repository;
  private final RoutePlanner routePlanner;
  private final CallerIdentity callerIdentity;

  /**
   * Creates the service.
   *
   * @param repository the journey repository
   * @param routePlanner the planner computing direct railway paths
   * @param callerIdentity the port identifying the authenticated caller
   */
  public TripService(
      RailTripRepository repository, RoutePlanner routePlanner, CallerIdentity callerIdentity) {
    this.repository = repository;
    this.routePlanner = routePlanner;
    this.callerIdentity = callerIdentity;
  }

  /**
   * Lists the journeys of the current caller, most recent first and undated ones last.
   *
   * @param network the network filter, or {@code null} for all networks
   * @return the caller's journeys
   */
  public List<TripResponse> list(@Nullable Network network) {
    var userId = callerIdentity.id();
    return repository.listOwned(userId, network).stream().map(TripResponse::of).toList();
  }

  /**
   * Plans and records a new journey for the current caller.
   *
   * @param request the journey details
   * @return the persisted journey
   * @throws RailhunterException if the route cannot be planned
   */
  @Transactional
  public TripResponse create(TripRequest request) {
    var userId = callerIdentity.id();
    var lineCode = normalizeLineCode(request.lineCode());
    var planned = planRoute(request, lineCode);

    var trip = new RailTrip();
    trip.userId = userId;
    applyRoute(trip, request, planned);

    repository.persist(trip);
    repository.flush();
    LOG.debug("Created trip {} for user {}", trip.id, userId);
    return TripResponse.of(trip);
  }

  /**
   * Replaces an existing journey owned by the current caller, replanning only when routing inputs
   * changed.
   *
   * @param id the journey identifier
   * @param request the updated journey details
   * @return the updated journey
   * @throws RailhunterException if the journey is missing, owned by another account, or cannot be
   *     planned
   */
  @Transactional
  public TripResponse update(UUID id, TripRequest request) {
    var userId = callerIdentity.id();
    var trip =
        repository
            .findOwned(id, userId)
            .orElseThrow(() -> new RailhunterException(Reason.TRIP_NOT_FOUND));

    var lineCode = normalizeLineCode(request.lineCode());
    if (needsReplan(trip, request, lineCode)) {
      var planned = planRoute(request, lineCode);
      applyRoute(trip, request, planned);
    } else {
      trip.date = request.date();
    }

    LOG.debug("Updated trip {} for user {}", id, userId);
    return TripResponse.of(trip);
  }

  /**
   * Deletes a journey owned by the current caller.
   *
   * @param id the journey identifier
   * @throws RailhunterException if the journey does not exist or belongs to another account
   */
  @Transactional
  public void delete(UUID id) {
    var userId = callerIdentity.id();
    var trip =
        repository
            .findOwned(id, userId)
            .orElseThrow(() -> new RailhunterException(Reason.TRIP_NOT_FOUND));
    repository.delete(trip);
    LOG.debug("Deleted trip {} for user {}", id, userId);
  }

  private PlannedRoute planRoute(TripRequest request, @Nullable String lineCode) {
    return routePlanner.plan(
        new RouteRequest(
            request.network(), request.fromId(), request.toId(), request.trainType(), lineCode));
  }

  private static void applyRoute(RailTrip trip, TripRequest request, PlannedRoute planned) {
    trip.network = request.network();
    trip.fromId = request.fromId();
    trip.fromName = planned.fromName();
    trip.toId = request.toId();
    trip.toName = planned.toName();
    trip.date = request.date();
    trip.trainType = request.trainType();
    trip.lineCode = planned.lineCode();
    trip.distanceKm = planned.distanceKm();
    trip.path = planned.path();
  }

  private static boolean needsReplan(
      RailTrip trip, TripRequest request, @Nullable String lineCode) {
    return trip.network != request.network()
        || !trip.fromId.equals(request.fromId())
        || !trip.toId.equals(request.toId())
        || trip.trainType != request.trainType()
        || (lineCode != null && !lineCode.equals(trip.lineCode));
  }

  private static @Nullable String normalizeLineCode(@Nullable String lineCode) {
    return lineCode == null || lineCode.isBlank() ? null : lineCode;
  }
}
