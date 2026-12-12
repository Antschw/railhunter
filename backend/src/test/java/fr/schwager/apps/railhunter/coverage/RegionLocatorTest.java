package fr.schwager.apps.railhunter.coverage;

import static org.assertj.core.api.Assertions.assertThat;

import fr.schwager.apps.railhunter.coverage.RegionLocator.RegionCode;
import fr.schwager.apps.railhunter.entity.Network;
import fr.schwager.apps.railhunter.entity.RailTrip;
import fr.schwager.apps.railhunter.entity.TrainType;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class RegionLocatorTest {

  @ParameterizedTest
  @DisplayName("A station keyword locates its region")
  @CsvSource({
    "Lyon, ARA",
    "Dijon, BFC",
    "Rennes, BRE",
    "Tours, CVL",
    "Strasbourg, GES",
    "Lille, HDF",
    "Paris, IDF",
    "Rouen, NOR",
    "Bordeaux, NAQ",
    "Toulouse, OCC",
    "Nantes, PDL",
    "Marseille, PAC"
  })
  void station_keyword_locates_region(String stationName, RegionCode expected) {
    assertThat(RegionLocator.regionOfStation("FR-1", stationName, null, null)).isEqualTo(expected);
  }

  @Test
  @DisplayName("Corsica is located from its coordinates")
  void corse_is_located_from_coordinates() {
    assertThat(RegionLocator.regionFromCoordinates(9.0, 42.0)).isEqualTo(RegionCode.COR);
  }

  @ParameterizedTest
  @DisplayName("Accents in station names are stripped before matching keywords")
  @CsvSource({
    "Saint-\u00c9tienne, ARA",
    "Ch\u00e2teauroux, CVL",
    "B\u00e9ziers, OCC",
    "N\u00eemes, OCC",
    "\u00c9vreux, NOR",
    "Orl\u00e9ans, CVL",
    "Besan\u00e7on, BFC"
  })
  void accents_are_stripped(String stationName, RegionCode expected) {
    assertThat(RegionLocator.regionOfStation("FR-1", stationName, null, null)).isEqualTo(expected);
  }

  @Test
  @DisplayName("A station without keyword falls back on its coordinates")
  void station_without_keyword_uses_coordinates() {
    assertThat(RegionLocator.regionOfStation("FR-1", "Somewhere", 2.35, 48.85))
        .isEqualTo(RegionCode.IDF);
    assertThat(RegionLocator.regionOfStation("FR-1", "Somewhere", -0.5, 47.0))
        .isEqualTo(RegionCode.PDL);
  }

  @Test
  @DisplayName("A station without keyword and without coordinates defaults to Ile-de-France")
  void station_without_keyword_nor_coordinates_defaults_to_idf() {
    assertThat(RegionLocator.regionOfStation("FR-1", "Somewhere", null, null))
        .isEqualTo(RegionCode.IDF);
  }

  @ParameterizedTest
  @DisplayName("An international station counts for no region")
  @CsvSource({"INT-LON, Londres", "FR-1, Londres", "FR-1, Gen\u00e8ve", "FR-1, Bruxelles-Midi"})
  void international_station_counts_for_no_region(String stationId, String stationName) {
    assertThat(RegionLocator.regionOfStation(stationId, stationName, null, null)).isNull();
    assertThat(RegionLocator.regionsOf(internationalTrip(stationId, stationName))).isEmpty();
  }

  @Test
  @DisplayName("A journey visits the regions of both stations and of its path")
  void journey_visits_stations_and_path_regions() {
    var trip =
        trip("FR-1", "Paris Gare de Lyon", "FR-2", "Lyon Part-Dieu", 2.35, 48.85, 4.85, 45.76);

    var regions = RegionLocator.regionsOf(trip);

    assertThat(regions).containsExactlyInAnyOrder(RegionCode.IDF, RegionCode.ARA);
  }

  private static RailTrip internationalTrip(String fromId, String fromName) {
    return trip(fromId, fromName, "INT-Y", "Londres");
  }

  private static RailTrip trip(
      String fromId, String fromName, String toId, String toName, double... lonLat) {
    var trip = new RailTrip();
    trip.id = UUID.randomUUID();
    trip.userId = UUID.randomUUID();
    trip.network = Network.NATIONAL;
    trip.fromId = fromId;
    trip.fromName = fromName;
    trip.toId = toId;
    trip.toName = toName;
    trip.trainType = TrainType.TER;
    trip.distanceKm = 1;
    List<List<Double>> path = new ArrayList<>();
    for (int i = 0; i < lonLat.length; i += 2) {
      path.add(List.of(lonLat[i], lonLat[i + 1]));
    }
    trip.path = path;
    return trip;
  }
}
