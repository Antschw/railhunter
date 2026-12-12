package fr.schwager.apps.railhunter.dto;

import static org.assertj.core.api.Assertions.assertThat;

import fr.schwager.apps.railhunter.entity.Network;
import fr.schwager.apps.railhunter.entity.RailTrip;
import fr.schwager.apps.railhunter.entity.TrainType;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** Mapping of a stored journey to the payload returned by the API. */
class TripResponseTest {

  private static final UUID ID = UUID.randomUUID();
  private static final Instant CREATED = Instant.ofEpochSecond(1_700_000_000L);

  @Test
  @DisplayName("maps every stored field of the journey")
  void of_maps_every_stored_field() {
    var trip = newRailTrip(LocalDate.of(2026, 1, 12), "RER A");

    var response = TripResponse.of(trip);

    assertThat(response.id()).isEqualTo(ID);
    assertThat(response.network()).isEqualTo(Network.IDF);
    assertThat(response.fromId()).isEqualTo("NORD");
    assertThat(response.fromName()).isEqualTo("Gare du Nord");
    assertThat(response.toId()).isEqualTo("LA-DEFENSE");
    assertThat(response.toName()).isEqualTo("La Defense");
    assertThat(response.date()).isEqualTo(LocalDate.of(2026, 1, 12));
    assertThat(response.trainType()).isEqualTo(TrainType.RER);
    assertThat(response.lineCode()).isEqualTo("RER A");
    assertThat(response.distanceKm()).isEqualTo(9.8);
    assertThat(response.path()).containsExactly(List.of(2.35, 48.88), List.of(2.24, 48.9));
    assertThat(response.createdAt()).isEqualTo(CREATED);
  }

  @Test
  @DisplayName("copies the path so later changes of the entity do not leak out")
  void of_copies_the_path_defensively() {
    var trip = newRailTrip(null, null);
    var mutablePath = new ArrayList<>(trip.path);
    trip.path = mutablePath;

    var response = TripResponse.of(trip);

    assertThat(response.path()).isNotSameAs(mutablePath);
    mutablePath.clear();
    assertThat(response.path()).hasSize(2);
  }

  @Test
  @DisplayName("keeps a journey without date and without line code")
  void of_keeps_a_missing_date_and_line_code() {
    var trip = newRailTrip(null, null);

    var response = TripResponse.of(trip);

    assertThat(response.date()).isNull();
    assertThat(response.lineCode()).isNull();
  }

  private static RailTrip newRailTrip(@Nullable LocalDate date, @Nullable String lineCode) {
    var trip = new RailTrip();
    trip.id = ID;
    trip.userId = UUID.randomUUID();
    trip.network = Network.IDF;
    trip.fromId = "NORD";
    trip.fromName = "Gare du Nord";
    trip.toId = "LA-DEFENSE";
    trip.toName = "La Defense";
    trip.date = date;
    trip.trainType = TrainType.RER;
    trip.lineCode = lineCode;
    trip.distanceKm = 9.8;
    trip.path = List.of(List.of(2.35, 48.88), List.of(2.24, 48.9));
    trip.createdAt = CREATED;
    trip.updatedAt = CREATED;
    return trip;
  }
}
