package fr.schwager.apps.railhunter.coverage;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import fr.schwager.apps.railhunter.entity.RailTrip;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.jspecify.annotations.Nullable;

/**
 * Locates points and journeys on the exported regions grid.
 *
 * <p>The index is built once from the packaged regions grid and the national station table, loaded
 * lazily on first use and shared safely between threads. A station is located by its identifier
 * when the station table knows it, by the ends of the journey path otherwise; a station known as
 * abroad counts for no region. A simplified path can have points kilometres apart, so every segment
 * is sampled at most every {@value #SAMPLE_STEP_METERS} meters.
 */
@ApplicationScoped
public class RegionIndex {

  private static final String REGIONS_PATH = "railhunter/data/regions.json";
  private static final String STATIONS_PATH = "railhunter/data/national-graph-stations.json";
  private static final double SAMPLE_STEP_METERS = 500.0;
  private static final double EARTH_RADIUS_METERS = 6_371_000.0;

  private final ObjectMapper mapper;
  private volatile @Nullable Grid grid;

  /**
   * Creates the index.
   *
   * @param mapper the JSON reader for the packaged datasets
   */
  @Inject
  public RegionIndex(ObjectMapper mapper) {
    this.mapper = mapper;
  }

  /**
   * Returns the region covering a point.
   *
   * @param lon the longitude, in degrees
   * @param lat the latitude, in degrees
   * @return the region, or empty when the point is outside the grid or maps to no region
   */
  public Optional<RegionCode> at(double lon, double lat) {
    return grid().at(lon, lat);
  }

  /**
   * Returns the regions a journey visits: the regions of both stations when the station table knows
   * their identifiers, the regions of the path ends for identifiers it does not know, and the
   * regions of every point met along the path. A station known as abroad counts for no region.
   *
   * @param trip the journey
   * @return the visited regions
   */
  public Set<RegionCode> regionsOf(RailTrip trip) {
    return grid().regionsOf(trip);
  }

  private Grid grid() {
    var loaded = grid;
    if (loaded == null) {
      synchronized (this) {
        loaded = grid;
        if (loaded == null) {
          loaded = load();
          grid = loaded;
        }
      }
    }
    return loaded;
  }

  private Grid load() {
    try (InputStream regionsInput = openResource(REGIONS_PATH);
        InputStream stationsInput = openResource(STATIONS_PATH)) {
      RegionGrid doc = mapper.readValue(regionsInput, RegionGrid.class);
      List<GraphStation> stations = mapper.readValue(stationsInput, new TypeReference<>() {});
      return new Grid(doc, stations);
    } catch (IOException e) {
      throw new UncheckedIOException("Failed to read the region datasets", e);
    }
  }

  private static InputStream openResource(String resourcePath) {
    var stream = RegionIndex.class.getClassLoader().getResourceAsStream(resourcePath);
    if (stream == null) {
      throw new UncheckedIOException(
          new IOException("Missing classpath resource: " + resourcePath));
    }
    return stream;
  }

  /**
   * A station row of the national graph station table.
   *
   * @param id the station identifier
   * @param region the region code, {@code null} for a station abroad
   */
  @JsonIgnoreProperties(ignoreUnknown = true)
  record GraphStation(String id, @Nullable String region) {}

  /**
   * A region of the exported grid.
   *
   * @param code the region code
   * @param networkKm the kilometres of network in this region
   */
  @JsonIgnoreProperties(ignoreUnknown = true)
  record RegionDef(String code, double networkKm) {}

  /**
   * The exported regions grid.
   *
   * @param west the longitude of the western edge of the grid, in degrees
   * @param south the latitude of the southern edge of the grid, in degrees
   * @param cellsPerDegree the number of grid cells per degree
   * @param columns the number of columns of the grid
   * @param regions the regions, by index
   * @param rows the flat runs of each row, from south to north
   */
  @JsonIgnoreProperties(ignoreUnknown = true)
  record RegionGrid(
      double west,
      double south,
      int cellsPerDegree,
      int columns,
      List<RegionDef> regions,
      List<List<Integer>> rows) {}

  /** The immutable lookup tables built from the packaged datasets. */
  private static final class Grid {

    private final double west;
    private final double south;
    private final int cellsPerDegree;
    private final int columns;
    private final List<RegionCode> regionByIndex;
    private final int[][] runsByRow;
    private final Map<String, RegionCode> regionByStationId;

    Grid(RegionGrid doc, List<GraphStation> stations) {
      this.west = doc.west();
      this.south = doc.south();
      this.cellsPerDegree = doc.cellsPerDegree();
      this.columns = doc.columns();
      this.regionByIndex =
          doc.regions().stream().map(RegionDef::code).map(RegionCode::valueOf).toList();
      this.runsByRow = new int[doc.rows().size()][];
      for (int row = 0; row < doc.rows().size(); row++) {
        var flat = doc.rows().get(row);
        int[] runs = new int[flat.size()];
        for (int i = 0; i < flat.size(); i++) {
          runs[i] = flat.get(i);
        }
        this.runsByRow[row] = runs;
      }
      Map<String, RegionCode> byId = new HashMap<>();
      for (GraphStation station : stations) {
        if (station.region() != null) {
          byId.put(station.id(), RegionCode.valueOf(station.region()));
        }
      }
      this.regionByStationId = Map.copyOf(byId);
    }

    Optional<RegionCode> at(double lon, double lat) {
      int column = (int) Math.floor((lon - west) * cellsPerDegree);
      int row = (int) Math.floor((lat - south) * cellsPerDegree);
      if (column < 0 || column >= columns || row < 0 || row >= runsByRow.length) {
        return Optional.empty();
      }
      int[] runs = runsByRow[row];
      int low = 0;
      int high = runs.length / 2 - 1;
      int found = -1;
      while (low <= high) {
        int middle = (low + high) / 2;
        if (runs[2 * middle] <= column) {
          found = middle;
          low = middle + 1;
        } else {
          high = middle - 1;
        }
      }
      if (found < 0) {
        return Optional.empty();
      }
      int regionIndex = runs[2 * found + 1];
      return regionIndex >= 0 ? Optional.of(regionByIndex.get(regionIndex)) : Optional.empty();
    }

    Set<RegionCode> regionsOf(RailTrip trip) {
      Set<RegionCode> visited = EnumSet.noneOf(RegionCode.class);
      List<List<Double>> path = trip.path;
      @Nullable List<Double> firstPoint = path.isEmpty() ? null : path.getFirst();
      @Nullable List<Double> lastPoint = path.isEmpty() ? null : path.getLast();
      addStationRegion(visited, trip.fromId, firstPoint);
      addStationRegion(visited, trip.toId, lastPoint);
      for (int i = 0; i + 1 < path.size(); i++) {
        sampleSegment(path.get(i), path.get(i + 1), visited);
      }
      if (path.size() == 1 && firstPoint != null) {
        at(firstPoint.get(0), firstPoint.get(1)).ifPresent(visited::add);
      }
      return visited;
    }

    private void addStationRegion(
        Set<RegionCode> visited, String stationId, @Nullable List<Double> pathEnd) {
      @Nullable RegionCode byId = regionByStationId.get(stationId);
      if (byId != null) {
        visited.add(byId);
      } else if (pathEnd != null) {
        at(pathEnd.get(0), pathEnd.get(1)).ifPresent(visited::add);
      }
    }

    private void sampleSegment(List<Double> from, List<Double> to, Set<RegionCode> visited) {
      double fromLon = from.get(0);
      double fromLat = from.get(1);
      double toLon = to.get(0);
      double toLat = to.get(1);
      int steps =
          (int)
              Math.max(
                  1, Math.ceil(segmentMeters(fromLon, fromLat, toLon, toLat) / SAMPLE_STEP_METERS));
      for (int step = 0; step <= steps; step++) {
        double fraction = (double) step / steps;
        at(fromLon + (toLon - fromLon) * fraction, fromLat + (toLat - fromLat) * fraction)
            .ifPresent(visited::add);
      }
    }

    private static double segmentMeters(
        double fromLon, double fromLat, double toLon, double toLat) {
      double dLat = Math.toRadians(toLat - fromLat);
      double dLon = Math.toRadians(toLon - fromLon);
      double h =
          Math.sin(dLat / 2) * Math.sin(dLat / 2)
              + Math.cos(Math.toRadians(fromLat))
                  * Math.cos(Math.toRadians(toLat))
                  * Math.sin(dLon / 2)
                  * Math.sin(dLon / 2);
      return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(h));
    }
  }
}
