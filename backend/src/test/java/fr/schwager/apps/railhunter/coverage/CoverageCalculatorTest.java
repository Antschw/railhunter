package fr.schwager.apps.railhunter.coverage;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.offset;

import fr.schwager.apps.railhunter.coverage.CoverageCalculator.Comparison;
import fr.schwager.apps.railhunter.entity.Network;
import fr.schwager.apps.railhunter.entity.RailTrip;
import fr.schwager.apps.railhunter.entity.TrainType;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class CoverageCalculatorTest {

  @Test
  @DisplayName("The same journey twice is counted once")
  void same_journey_twice_counts_once() {
    var trip = trip(Network.NATIONAL, 2.0, 48.0, 2.02, 48.0);

    var single = CoverageCalculator.of(List.of(trip), Network.NATIONAL);
    var twice = CoverageCalculator.of(List.of(trip, trip), Network.NATIONAL);

    assertThat(single.uniqueKm()).isPositive();
    assertThat(twice.uniqueKm()).isEqualTo(single.uniqueKm());
    assertThat(twice.cells()).hasSameSizeAs(single.cells());
  }

  @Test
  @DisplayName("The reverse direction of a journey covers the same cells")
  void reverse_direction_counts_once() {
    var forward = trip(Network.NATIONAL, 2.0, 48.0, 2.02, 48.0);
    var backward = trip(Network.NATIONAL, 2.02, 48.0, 2.0, 48.0);

    var oneWay = CoverageCalculator.of(List.of(forward), Network.NATIONAL);
    var roundTrip = CoverageCalculator.of(List.of(forward, backward), Network.NATIONAL);

    assertThat(roundTrip.uniqueKm()).isEqualTo(oneWay.uniqueKm());
  }

  @Test
  @DisplayName("Two partially overlapping journeys share only their common cells")
  void partially_overlapping_journeys_share_common_km() {
    var a = trip(Network.NATIONAL, 2.0, 48.0, 2.02, 48.0);
    var b = trip(Network.NATIONAL, 2.01, 48.0, 2.03, 48.0);
    var covA = CoverageCalculator.of(List.of(a), Network.NATIONAL);
    var covB = CoverageCalculator.of(List.of(b), Network.NATIONAL);
    var both = CoverageCalculator.of(List.of(a, b), Network.NATIONAL);

    Comparison comparison = CoverageCalculator.compare(covA, covB);
    assertThat(comparison.commonKm()).isPositive();
    assertThat(comparison.commonKm()).isLessThan(covA.uniqueKm());
    assertThat(comparison.callerOnlyKm()).isPositive();
    assertThat(comparison.otherOnlyKm()).isPositive();
    assertThat(comparison.overlapPercent()).isGreaterThan(0).isLessThan(100);
    assertThat(both.uniqueKm())
        .isLessThan(covA.uniqueKm() + covB.uniqueKm())
        .isGreaterThan(Math.max(covA.uniqueKm(), covB.uniqueKm()));
  }

  @Test
  @DisplayName("Unique kilometres are rounded to 0.1 km")
  void unique_km_is_rounded_to_tenth() {
    // About 111 m at the equator: one step, one cell, round(1.11) / 10 = 0.1 km.
    var trip = trip(Network.NATIONAL, 0.0, 0.0, 0.001, 0.0);

    var coverage = CoverageCalculator.of(List.of(trip), Network.NATIONAL);

    assertThat(coverage.uniqueKm()).isEqualTo(0.1);
  }

  @Test
  @DisplayName("The Ile-de-France network uses a finer grid than the national one")
  void idf_uses_finer_grid() {
    var trip = trip(Network.IDF, 2.0, 48.0, 2.02, 48.0);

    var national = CoverageCalculator.of(List.of(trip), Network.NATIONAL);
    var idf = CoverageCalculator.of(List.of(trip), Network.IDF);

    assertThat(idf.cells()).hasSizeGreaterThan(national.cells().size());
    assertThat(idf.uniqueKm()).isCloseTo(national.uniqueKm(), offset(0.2));
  }

  @Test
  @DisplayName("A comparison of a coverage with itself is fully common")
  void self_comparison_is_fully_common() {
    var trip = trip(Network.NATIONAL, 2.0, 48.0, 2.02, 48.0);
    var coverage = CoverageCalculator.of(List.of(trip), Network.NATIONAL);

    var comparison = CoverageCalculator.compare(coverage, coverage);

    assertThat(comparison.commonKm()).isEqualTo(coverage.uniqueKm());
    assertThat(comparison.callerOnlyKm()).isZero();
    assertThat(comparison.otherOnlyKm()).isZero();
    assertThat(comparison.overlapPercent()).isEqualTo(100.0);
  }

  private static RailTrip trip(Network network, double... lonLat) {
    var trip = new RailTrip();
    trip.id = UUID.randomUUID();
    trip.userId = UUID.randomUUID();
    trip.network = network;
    trip.fromId = "A";
    trip.fromName = "A";
    trip.toId = "B";
    trip.toName = "B";
    trip.trainType = network == Network.IDF ? TrainType.METRO : TrainType.TER;
    trip.distanceKm = 1;
    List<List<Double>> path = new ArrayList<>();
    for (int i = 0; i < lonLat.length; i += 2) {
      path.add(List.of(lonLat[i], lonLat[i + 1]));
    }
    trip.path = path;
    return trip;
  }
}
