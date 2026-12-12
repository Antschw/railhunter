package fr.schwager.apps.railhunter.coverage;

import fr.schwager.apps.railhunter.entity.Network;
import fr.schwager.apps.railhunter.entity.RailTrip;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Measures what a set of journeys covers of a railway network.
 *
 * <p>Each journey path is discretized onto a spatial grid: a segment is split into steps of about
 * {@code stepMeters} and every step lands in one grid cell. The first journey to enter a cell gives
 * it its length, so a repeated journey on the same track is counted only once.
 *
 * <p>Pure functions, no CDI state: the grid parameters depend only on the network (300 m steps on a
 * 0.003 grid for the national network, 100 m steps on a 0.001 grid for Ile-de-France).
 */
public final class CoverageCalculator {

  private static final double EARTH_RADIUS_M = 6_371_000;
  private static final double STEP_NATIONAL_M = 300;
  private static final double STEP_IDF_M = 100;
  private static final double GRID_NATIONAL = 0.003;
  private static final double GRID_IDF = 0.001;

  private CoverageCalculator() {}

  /**
   * A grid cell, identified by the rounded grid coordinates of its centre.
   *
   * @param lon the rounded longitude index
   * @param lat the rounded latitude index
   */
  public record Cell(long lon, long lat) {}

  /**
   * The cells covered by journeys, each keeping the length in meters attributed by the first
   * journey that entered it.
   */
  public static final class Coverage {

    private final Map<Cell, Double> cells;

    private Coverage(Map<Cell, Double> cells) {
      this.cells = cells;
    }

    /**
     * Returns the covered cells.
     *
     * @return the cells
     */
    public Set<Cell> cells() {
      return cells.keySet();
    }

    /**
     * Returns the unique kilometres covered: the sum of the cell lengths, rounded to 0.1 km.
     *
     * @return the unique kilometres
     */
    public double uniqueKm() {
      double meters = 0;
      for (var length : cells.values()) {
        meters += length;
      }
      return jsRound(meters / 100) / 10;
    }
  }

  /**
   * The kilometre figures shared by two coverages.
   *
   * @param commonKm kilometres covered by both
   * @param callerOnlyKm kilometres covered only by the caller
   * @param otherOnlyKm kilometres covered only by the other traveller
   * @param overlapPercent common kilometres over the smaller unique coverage, capped at 100
   */
  public record Comparison(
      double commonKm, double callerOnlyKm, double otherOnlyKm, double overlapPercent) {}

  /**
   * Computes the coverage of journeys on a network.
   *
   * @param trips the journeys
   * @param network the network, which selects the grid parameters
   * @return the coverage
   */
  public static Coverage of(List<RailTrip> trips, Network network) {
    var stepMeters = stepMeters(network);
    var grid = grid(network);
    Map<Cell, Double> cells = new HashMap<>();
    for (var trip : trips) {
      var pts = trip.path;
      if (pts == null || pts.size() < 2) {
        continue;
      }
      for (int i = 1; i < pts.size(); i++) {
        var a = pts.get(i - 1);
        var b = pts.get(i);
        var segLen = distMeters(a.get(0), a.get(1), b.get(0), b.get(1));
        if (segLen <= 0) {
          continue;
        }
        var steps = Math.max(1, (int) Math.ceil(segLen / stepMeters));
        var stepDist = segLen / steps;
        for (int s = 0; s < steps; s++) {
          var tMid = (s + 0.5) / steps;
          var lonM = a.get(0) + (b.get(0) - a.get(0)) * tMid;
          var latM = a.get(1) + (b.get(1) - a.get(1)) * tMid;
          cells.putIfAbsent(
              new Cell((long) jsRound(lonM / grid), (long) jsRound(latM / grid)), stepDist);
        }
      }
    }
    return new Coverage(cells);
  }

  /**
   * Compares two coverages: common kilometres and the percentage of the smaller coverage that is
   * shared.
   *
   * @param caller the caller's coverage
   * @param other the other traveller's coverage
   * @return the comparison figures
   */
  public static Comparison compare(Coverage caller, Coverage other) {
    double commonMeters = 0;
    for (var entry : caller.cells.entrySet()) {
      if (other.cells.containsKey(entry.getKey())) {
        commonMeters += entry.getValue();
      }
    }
    var commonKm = jsRound(commonMeters / 100) / 10;
    var callerUniqueKm = caller.uniqueKm();
    var otherUniqueKm = other.uniqueKm();
    var callerOnlyKm = Math.max(0, jsRound((callerUniqueKm - commonKm) * 10) / 10);
    var otherOnlyKm = Math.max(0, jsRound((otherUniqueKm - commonKm) * 10) / 10);
    var minUnique = Math.min(callerUniqueKm, otherUniqueKm);
    var overlapPercent =
        minUnique > 0 ? Math.min(100, jsRound(commonKm / minUnique * 1000) / 10) : 0;
    return new Comparison(commonKm, callerOnlyKm, otherOnlyKm, overlapPercent);
  }

  private static double stepMeters(Network network) {
    return network == Network.IDF ? STEP_IDF_M : STEP_NATIONAL_M;
  }

  private static double grid(Network network) {
    return network == Network.IDF ? GRID_IDF : GRID_NATIONAL;
  }

  private static double distMeters(double lon1, double lat1, double lon2, double lat2) {
    var dLat = Math.toRadians(lat2 - lat1);
    var dLon = Math.toRadians(lon2 - lon1);
    var s =
        Math.sin(dLat / 2) * Math.sin(dLat / 2)
            + Math.cos(Math.toRadians(lat1))
                * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLon / 2)
                * Math.sin(dLon / 2);
    return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(s));
  }

  /** JavaScript {@code Math.round} semantics: {@code Math.floor(x + 0.5)}. */
  private static double jsRound(double x) {
    return Math.floor(x + 0.5);
  }
}
