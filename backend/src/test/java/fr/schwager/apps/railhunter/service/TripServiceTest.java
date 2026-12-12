package fr.schwager.apps.railhunter.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import fr.schwager.apps.railhunter.dto.TripRequest;
import fr.schwager.apps.railhunter.entity.Network;
import fr.schwager.apps.railhunter.entity.RailTrip;
import fr.schwager.apps.railhunter.entity.TrainType;
import fr.schwager.apps.railhunter.exception.RailhunterException;
import fr.schwager.apps.railhunter.exception.RailhunterException.Reason;
import fr.schwager.apps.railhunter.repository.RailTripRepository;
import fr.schwager.apps.railhunter.routing.RoutePlanner;
import fr.schwager.apps.railhunter.routing.RoutePlanner.PlannedRoute;
import fr.schwager.apps.railhunter.routing.RoutePlanner.RouteRequest;
import fr.schwager.module.identity.CallerIdentity;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

/**
 * Business rules of the journey service: ownership, not-found refusals and the decision to replan
 * or to keep the stored route on update.
 */
@ExtendWith(MockitoExtension.class)
class TripServiceTest {

  private static final UUID OWNER = UUID.randomUUID();
  private static final UUID OTHER = UUID.randomUUID();
  private static final UUID TRIP_ID = UUID.randomUUID();
  private static final Instant CREATED = Instant.ofEpochSecond(1_700_000_000L);
  private static final PlannedRoute NATIONAL_ROUTE =
      new PlannedRoute(
          "Paris Nord", "Lyon", null, 425.3, List.of(List.of(2.35, 48.85), List.of(4.83, 45.76)));
  private static final PlannedRoute RER_ROUTE =
      new PlannedRoute(
          "Gare du Nord",
          "La Defense",
          "RER A",
          9.8,
          List.of(List.of(2.35, 48.88), List.of(2.24, 48.9)));

  @Mock RailTripRepository repository;
  @Mock RoutePlanner routePlanner;
  @Mock CallerIdentity callerIdentity;

  private TripService tripService;

  @BeforeEach
  void setUp() {
    tripService = new TripService(repository, routePlanner, callerIdentity);
  }

  @Test
  @DisplayName("lists the journeys of the caller")
  void list_returns_the_journeys_of_the_caller() {
    when(callerIdentity.id()).thenReturn(OWNER);
    when(repository.listOwned(OWNER, null)).thenReturn(List.of(storedTrip(null)));

    var responses = tripService.list(null);

    assertThat(responses).hasSize(1);
    assertThat(responses.getFirst().fromId()).isEqualTo("NORD");
    assertThat(responses.getFirst().network()).isEqualTo(Network.IDF);
  }

  @Test
  @DisplayName("passes the network filter to the repository")
  void list_passes_the_network_filter_to_the_repository() {
    when(callerIdentity.id()).thenReturn(OWNER);
    when(repository.listOwned(OWNER, Network.NATIONAL)).thenReturn(List.of());

    assertThat(tripService.list(Network.NATIONAL)).isEmpty();

    verify(repository).listOwned(OWNER, Network.NATIONAL);
  }

  @Test
  @DisplayName("records a journey planned by the route planner and owned by the caller")
  void create_persists_the_planned_route_owned_by_the_caller() {
    var request =
        new TripRequest(
            Network.NATIONAL, "PARIS-NORD", "LYON", TrainType.TGV, null, LocalDate.of(2026, 1, 12));
    when(callerIdentity.id()).thenReturn(OWNER);
    when(routePlanner.plan(any(RouteRequest.class))).thenReturn(NATIONAL_ROUTE);
    doAnswer(
            invocation -> {
              RailTrip persisted = invocation.getArgument(0);
              persisted.id = TRIP_ID;
              persisted.createdAt = CREATED;
              persisted.updatedAt = CREATED;
              return null;
            })
        .when(repository)
        .persist(any(RailTrip.class));

    var response = tripService.create(request);

    assertThat(response.id()).isEqualTo(TRIP_ID);
    assertThat(response.createdAt()).isEqualTo(CREATED);
    assertThat(response.network()).isEqualTo(Network.NATIONAL);
    assertThat(response.fromId()).isEqualTo("PARIS-NORD");
    assertThat(response.fromName()).isEqualTo("Paris Nord");
    assertThat(response.toId()).isEqualTo("LYON");
    assertThat(response.toName()).isEqualTo("Lyon");
    assertThat(response.date()).isEqualTo(LocalDate.of(2026, 1, 12));
    assertThat(response.trainType()).isEqualTo(TrainType.TGV);
    assertThat(response.lineCode()).isNull();
    assertThat(response.distanceKm()).isEqualTo(425.3);
    assertThat(response.path()).containsExactly(List.of(2.35, 48.85), List.of(4.83, 45.76));

    var captor = ArgumentCaptor.forClass(RailTrip.class);
    verify(repository).persist(captor.capture());
    assertThat(captor.getValue().userId).isEqualTo(OWNER);
    assertThat(captor.getValue().lineCode).isNull();
    verify(repository).flush();
  }

  @Test
  @DisplayName("treats a blank line code as absent when recording")
  void create_treats_a_blank_line_code_as_absent() {
    var request = new TripRequest(Network.IDF, "NORD", "LA-DEFENSE", TrainType.RER, "   ", null);
    when(callerIdentity.id()).thenReturn(OWNER);
    when(routePlanner.plan(
            new RouteRequest(Network.IDF, "NORD", "LA-DEFENSE", TrainType.RER, null)))
        .thenReturn(RER_ROUTE);

    var response = tripService.create(request);

    assertThat(response.lineCode()).isEqualTo("RER A");
    verify(routePlanner)
        .plan(new RouteRequest(Network.IDF, "NORD", "LA-DEFENSE", TrainType.RER, null));
  }

  @Test
  @DisplayName("propagates a planner refusal without persisting anything")
  void create_propagates_a_planner_refusal_without_persisting() {
    var request =
        new TripRequest(Network.NATIONAL, "PARIS-NORD", "LYON", TrainType.TGV, null, null);
    when(callerIdentity.id()).thenReturn(OWNER);
    when(routePlanner.plan(any(RouteRequest.class)))
        .thenThrow(new RailhunterException(Reason.NO_ROUTE));

    assertThatExceptionOfType(RailhunterException.class)
        .isThrownBy(() -> tripService.create(request))
        .withMessage(Reason.NO_ROUTE.name());

    verify(repository, never()).persist(any(RailTrip.class));
    verify(repository, never()).flush();
  }

  @Test
  @DisplayName("refuses to update a journey that does not exist")
  void update_of_a_missing_journey_is_not_found() {
    var request = new TripRequest(Network.IDF, "NORD", "LA-DEFENSE", TrainType.RER, null, null);
    when(callerIdentity.id()).thenReturn(OWNER);
    when(repository.findOwned(TRIP_ID, OWNER)).thenReturn(Optional.empty());

    assertThatExceptionOfType(RailhunterException.class)
        .isThrownBy(() -> tripService.update(TRIP_ID, request))
        .withMessage(Reason.TRIP_NOT_FOUND.name());

    verifyNoInteractions(routePlanner);
  }

  @Test
  @DisplayName("refuses to update a journey of another account")
  void update_of_a_journey_of_another_account_is_not_found() {
    var request = new TripRequest(Network.IDF, "NORD", "LA-DEFENSE", TrainType.RER, null, null);
    when(callerIdentity.id()).thenReturn(OTHER);
    when(repository.findOwned(TRIP_ID, OTHER)).thenReturn(Optional.empty());

    assertThatExceptionOfType(RailhunterException.class)
        .isThrownBy(() -> tripService.update(TRIP_ID, request))
        .withMessage(Reason.TRIP_NOT_FOUND.name());

    verify(repository).findOwned(TRIP_ID, OTHER);
    verifyNoInteractions(routePlanner);
  }

  @Test
  @DisplayName("replans when the network changed")
  void update_replans_when_the_network_changed() {
    var trip = storedTrip(null);
    var request = new TripRequest(Network.NATIONAL, "NORD", "LYON", TrainType.TGV, null, null);
    when(callerIdentity.id()).thenReturn(OWNER);
    when(repository.findOwned(TRIP_ID, OWNER)).thenReturn(Optional.of(trip));
    when(routePlanner.plan(any(RouteRequest.class))).thenReturn(NATIONAL_ROUTE);

    var response = tripService.update(TRIP_ID, request);

    assertThat(response.network()).isEqualTo(Network.NATIONAL);
    assertThat(response.fromName()).isEqualTo("Paris Nord");
    assertThat(response.toName()).isEqualTo("Lyon");
    assertThat(response.lineCode()).isNull();
    assertThat(response.distanceKm()).isEqualTo(425.3);
    assertThat(response.path()).containsExactly(List.of(2.35, 48.85), List.of(4.83, 45.76));
    assertThat(response.date()).isNull();
  }

  @Test
  @DisplayName("replans when the departure changed")
  void update_replans_when_the_departure_changed() {
    var trip = storedTrip(null);
    var request =
        new TripRequest(Network.IDF, "CHARLES-DE-GAULLE", "LA-DEFENSE", TrainType.RER, null, null);
    var planned = new PlannedRoute("Charles de Gaulle 2", "La Defense", "RER B", 7.1, List.of());
    when(callerIdentity.id()).thenReturn(OWNER);
    when(repository.findOwned(TRIP_ID, OWNER)).thenReturn(Optional.of(trip));
    when(routePlanner.plan(any(RouteRequest.class))).thenReturn(planned);

    var response = tripService.update(TRIP_ID, request);

    assertThat(response.fromId()).isEqualTo("CHARLES-DE-GAULLE");
    assertThat(response.fromName()).isEqualTo("Charles de Gaulle 2");
    assertThat(response.lineCode()).isEqualTo("RER B");
    assertThat(response.distanceKm()).isEqualTo(7.1);
  }

  @Test
  @DisplayName("replans when the arrival changed")
  void update_replans_when_the_arrival_changed() {
    var trip = storedTrip(null);
    var request = new TripRequest(Network.IDF, "NORD", "GENTILLY", TrainType.RER, null, null);
    var planned = new PlannedRoute("Gare du Nord", "Gentilly", "RER B", 5.0, List.of());
    when(callerIdentity.id()).thenReturn(OWNER);
    when(repository.findOwned(TRIP_ID, OWNER)).thenReturn(Optional.of(trip));
    when(routePlanner.plan(any(RouteRequest.class))).thenReturn(planned);

    var response = tripService.update(TRIP_ID, request);

    assertThat(response.toId()).isEqualTo("GENTILLY");
    assertThat(response.toName()).isEqualTo("Gentilly");
    assertThat(response.lineCode()).isEqualTo("RER B");
  }

  @Test
  @DisplayName("replans when the train type changed")
  void update_replans_when_the_train_type_changed() {
    var trip = storedTrip(null);
    var request = new TripRequest(Network.IDF, "NORD", "LA-DEFENSE", TrainType.TRAMWAY, null, null);
    var planned = new PlannedRoute("Gare du Nord", "La Defense", "T3A", 4.2, List.of());
    when(callerIdentity.id()).thenReturn(OWNER);
    when(repository.findOwned(TRIP_ID, OWNER)).thenReturn(Optional.of(trip));
    when(routePlanner.plan(any(RouteRequest.class))).thenReturn(planned);

    var response = tripService.update(TRIP_ID, request);

    assertThat(response.trainType()).isEqualTo(TrainType.TRAMWAY);
    assertThat(response.lineCode()).isEqualTo("T3A");
  }

  @Test
  @DisplayName("replans when the line changed")
  void update_replans_when_the_line_changed() {
    var trip = storedTrip(null);
    var request = new TripRequest(Network.IDF, "NORD", "LA-DEFENSE", TrainType.RER, "RER B", null);
    var planned = new PlannedRoute("Gare du Nord", "La Defense", "RER B", 9.8, List.of());
    when(callerIdentity.id()).thenReturn(OWNER);
    when(repository.findOwned(TRIP_ID, OWNER)).thenReturn(Optional.of(trip));
    when(routePlanner.plan(any(RouteRequest.class))).thenReturn(planned);

    var response = tripService.update(TRIP_ID, request);

    assertThat(response.lineCode()).isEqualTo("RER B");
    verify(routePlanner)
        .plan(new RouteRequest(Network.IDF, "NORD", "LA-DEFENSE", TrainType.RER, "RER B"));
  }

  @Test
  @DisplayName("keeps the stored route when only the date changed")
  void update_keeps_the_stored_route_when_only_the_date_changed() {
    var trip = storedTrip("RER A");
    var request =
        new TripRequest(
            Network.IDF, "NORD", "LA-DEFENSE", TrainType.RER, null, LocalDate.of(2026, 4, 5));
    when(callerIdentity.id()).thenReturn(OWNER);
    when(repository.findOwned(TRIP_ID, OWNER)).thenReturn(Optional.of(trip));

    var response = tripService.update(TRIP_ID, request);

    assertThat(response.date()).isEqualTo(LocalDate.of(2026, 4, 5));
    assertThat(response.lineCode()).isEqualTo("RER A");
    assertThat(response.fromName()).isEqualTo("Gare du Nord");
    assertThat(response.distanceKm()).isEqualTo(9.8);
    assertThat(response.path()).containsExactly(List.of(2.35, 48.88), List.of(2.24, 48.9));
    verifyNoInteractions(routePlanner);
  }

  @Test
  @DisplayName("keeps the stored line and path when the request has no line code")
  void update_keeps_the_stored_line_when_the_request_has_no_line_code() {
    var trip = storedTrip("RER A");
    var request = new TripRequest(Network.IDF, "NORD", "LA-DEFENSE", TrainType.RER, null, null);
    when(callerIdentity.id()).thenReturn(OWNER);
    when(repository.findOwned(TRIP_ID, OWNER)).thenReturn(Optional.of(trip));

    var response = tripService.update(TRIP_ID, request);

    assertThat(response.lineCode()).isEqualTo("RER A");
    assertThat(response.path()).containsExactly(List.of(2.35, 48.88), List.of(2.24, 48.9));
    verifyNoInteractions(routePlanner);
  }

  @Test
  @DisplayName("does not replan when the requested line is the stored one")
  void update_does_not_replan_when_the_requested_line_is_unchanged() {
    var trip = storedTrip("RER A");
    var request = new TripRequest(Network.IDF, "NORD", "LA-DEFENSE", TrainType.RER, "RER A", null);
    when(callerIdentity.id()).thenReturn(OWNER);
    when(repository.findOwned(TRIP_ID, OWNER)).thenReturn(Optional.of(trip));

    var response = tripService.update(TRIP_ID, request);

    assertThat(response.lineCode()).isEqualTo("RER A");
    verifyNoInteractions(routePlanner);
  }

  @Test
  @DisplayName("applies a null date from the request")
  void update_applies_a_null_date_from_the_request() {
    var trip = storedTrip(null);
    assertThat(trip.date).isNotNull();
    var request = new TripRequest(Network.IDF, "NORD", "LA-DEFENSE", TrainType.RER, null, null);
    when(callerIdentity.id()).thenReturn(OWNER);
    when(repository.findOwned(TRIP_ID, OWNER)).thenReturn(Optional.of(trip));

    var response = tripService.update(TRIP_ID, request);

    assertThat(response.date()).isNull();
    verifyNoInteractions(routePlanner);
  }

  @Test
  @DisplayName("deletes a journey owned by the caller")
  void delete_removes_an_owned_journey() {
    var trip = storedTrip(null);
    when(callerIdentity.id()).thenReturn(OWNER);
    when(repository.findOwned(TRIP_ID, OWNER)).thenReturn(Optional.of(trip));

    tripService.delete(TRIP_ID);

    verify(repository).delete(trip);
  }

  @Test
  @DisplayName("refuses to delete a journey of another account as not found")
  void delete_of_a_missing_or_foreign_journey_is_not_found() {
    when(callerIdentity.id()).thenReturn(OWNER);
    when(repository.findOwned(TRIP_ID, OWNER)).thenReturn(Optional.empty());

    assertThatExceptionOfType(RailhunterException.class)
        .isThrownBy(() -> tripService.delete(TRIP_ID))
        .withMessage(Reason.TRIP_NOT_FOUND.name());

    verify(repository, never()).delete(any(RailTrip.class));
  }

  private static RailTrip storedTrip(@Nullable String lineCode) {
    var trip = new RailTrip();
    trip.id = TRIP_ID;
    trip.userId = OWNER;
    trip.network = Network.IDF;
    trip.fromId = "NORD";
    trip.fromName = "Gare du Nord";
    trip.toId = "LA-DEFENSE";
    trip.toName = "La Defense";
    trip.date = LocalDate.of(2026, 3, 1);
    trip.trainType = TrainType.RER;
    trip.lineCode = lineCode;
    trip.distanceKm = 9.8;
    trip.path = List.of(List.of(2.35, 48.88), List.of(2.24, 48.9));
    trip.createdAt = CREATED;
    trip.updatedAt = CREATED;
    return trip;
  }
}
