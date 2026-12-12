package fr.schwager.apps.railhunter.coverage;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import fr.schwager.apps.railhunter.entity.Network;
import fr.schwager.apps.railhunter.entity.RailTrip;
import fr.schwager.apps.railhunter.entity.TrainType;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** Lookup of the exported regions grid and of journey coverage, on the shipped data. */
class RegionIndexTest {

  private static final String PARIS_GARE_DE_LYON = "c03513d2-f312-11e3-90ff-015864e0362d";
  private static final String MAGENTA = "e14b27ee-19bf-11e5-a6ff-01fc64e0362d";
  private static final String BASEL = "INT-bale-cff";

  private RegionIndex index;

  @BeforeEach
  void setUp() {
    index = new RegionIndex(new ObjectMapper());
  }

  @Test
  @DisplayName("Paris Gare de Lyon's position is Ile-de-France")
  void paris_gare_de_lyon_is_idf() {
    assertThat(index.at(2.3734, 48.8443)).contains(RegionCode.IDF);
  }

  @Test
  @DisplayName("Saint-Quentin's position is Hauts-de-France")
  void saint_quentin_is_hdf() {
    assertThat(index.at(3.2876, 49.8466)).contains(RegionCode.HDF);
  }

  @Test
  @DisplayName("Magenta's position is Ile-de-France")
  void magenta_is_idf() {
    assertThat(index.at(2.35837, 48.88034)).contains(RegionCode.IDF);
  }

  @Test
  @DisplayName("A point in the sea, in Switzerland or outside the grid is empty")
  void points_outside_france_are_empty() {
    assertThat(index.at(-2.0, 45.5)).isEmpty();
    assertThat(index.at(7.0, 46.5)).isEmpty();
    assertThat(index.at(20.0, 55.0)).isEmpty();
  }

  @Test
  @DisplayName("A point on a run boundary belongs to the run starting at that column")
  void point_on_a_run_boundary_belongs_to_the_right_run() {
    // Row at latitude 48.845: the Centre-Val de Loire run ends where Ile-de-France starts, at
    // longitude 1.58; Hauts-de-France starts at longitude 3.45 inside Ile-de-France.
    assertThat(index.at(1.58, 48.845)).contains(RegionCode.IDF);
    assertThat(index.at(1.5799, 48.845)).contains(RegionCode.CVL);
    assertThat(index.at(3.45, 48.845)).contains(RegionCode.HDF);
    assertThat(index.at(3.4499, 48.845)).contains(RegionCode.IDF);
  }

  @Test
  @DisplayName("A straight journey from Paris to Lyon crosses four regions")
  void straight_paris_to_lyon_path_crosses_four_regions() {
    var trip = trip("UNKNOWN-FROM", "UNKNOWN-TO", 2.37, 48.84, 4.86, 45.76);

    assertThat(index.regionsOf(trip))
        .containsExactlyInAnyOrder(RegionCode.IDF, RegionCode.BFC, RegionCode.CVL, RegionCode.ARA);
  }

  @Test
  @DisplayName("A journey to a station abroad counts only the French part")
  void journey_to_a_foreign_station_counts_only_the_french_part() {
    var trip = trip(PARIS_GARE_DE_LYON, BASEL, 2.3734, 48.8443, 7.5897, 47.5475);

    assertThat(index.regionsOf(trip))
        .containsExactlyInAnyOrder(RegionCode.IDF, RegionCode.BFC, RegionCode.GES);

    var frenchOnly = trip("UNKNOWN-FROM", BASEL, 2.3734, 48.8443);

    assertThat(index.regionsOf(frenchOnly)).containsExactly(RegionCode.IDF);
  }

  @Test
  @DisplayName("A station known to the station table wins over the path coordinates")
  void station_known_to_the_table_wins_over_coordinates() {
    // The path lies at sea; only the station identifier can place Magenta in Ile-de-France.
    var trip = trip(MAGENTA, "UNKNOWN-TO", -2.0, 45.5, -1.9, 45.6);

    assertThat(index.regionsOf(trip)).containsExactly(RegionCode.IDF);
  }

  private static RailTrip trip(String fromId, String toId, double... lonLat) {
    var trip = new RailTrip();
    trip.id = UUID.randomUUID();
    trip.userId = UUID.randomUUID();
    trip.network = Network.NATIONAL;
    trip.fromId = fromId;
    trip.fromName = "From";
    trip.toId = toId;
    trip.toName = "To";
    trip.trainType = TrainType.TGV;
    trip.distanceKm = 1;
    List<List<Double>> path = new ArrayList<>();
    for (int i = 0; i < lonLat.length; i += 2) {
      path.add(List.of(lonLat[i], lonLat[i + 1]));
    }
    trip.path = path;
    return trip;
  }
}
