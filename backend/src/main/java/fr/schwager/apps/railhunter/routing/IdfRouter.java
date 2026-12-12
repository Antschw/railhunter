package fr.schwager.apps.railhunter.routing;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import fr.schwager.apps.railhunter.entity.TrainType;
import fr.schwager.apps.railhunter.exception.RailhunterException;
import fr.schwager.apps.railhunter.exception.RailhunterException.Reason;
import fr.schwager.apps.railhunter.routing.RailGraph.Coord;
import fr.schwager.apps.railhunter.routing.RoutePlanner.PlannedRoute;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.jspecify.annotations.Nullable;

/**
 * Plans journeys on one line of the Ile-de-France network: the shortest way along the drawn track
 * of that line between the two stations.
 *
 * <p>The graph of a line is built the first time the line is used and cached. Instances are safe to
 * share between threads.
 */
final class IdfRouter {

  private static final String DATA = "railhunter/data/";
  private static final double NODE_SNAP_METERS = 25.0;
  private static final double STATION_SNAP_METERS = 800.0;
  private static final double METERS_PER_DEGREE_LON = 73_000.0;
  private static final double METERS_PER_DEGREE_LAT = 111_000.0;

  /**
   * A station of the Ile-de-France network.
   *
   * @param id the station identifier
   * @param name the station name
   * @param lon the longitude in degrees
   * @param lat the latitude in degrees
   * @param lines the codes of the lines serving the station
   */
  @JsonIgnoreProperties(ignoreUnknown = true)
  record Station(String id, String name, double lon, double lat, List<String> lines) {}

  /**
   * A line of the Ile-de-France network.
   *
   * @param code the line code
   * @param name the line name
   * @param mode the kind of train running on the line
   */
  @JsonIgnoreProperties(ignoreUnknown = true)
  record Line(String code, String name, @Nullable TrainType mode) {}

  private record Edge(int to, double meters) {}

  private record LineGraph(
      List<Coord> nodes, List<List<Edge>> adjacency, Map<String, Integer> stationNodes) {}

  private final Map<String, Station> stationsById;
  private final List<Station> stations;
  private final Map<String, Line> linesByCode;
  private final Map<String, List<List<Coord>>> tracks;
  private final Map<String, LineGraph> lineGraphs = new ConcurrentHashMap<>();

  /**
   * Creates a router.
   *
   * @param stations the stations, in file order
   * @param lines the lines
   * @param tracks the drawn polylines of each line code, in file order
   */
  IdfRouter(List<Station> stations, List<Line> lines, Map<String, List<List<Coord>>> tracks) {
    this.stations = List.copyOf(stations);
    var byId = new HashMap<String, Station>();
    for (Station station : stations) {
      byId.put(station.id(), station);
    }
    this.stationsById = Collections.unmodifiableMap(byId);
    var byCode = new HashMap<String, Line>();
    for (Line line : lines) {
      byCode.putIfAbsent(line.code(), line);
    }
    this.linesByCode = Collections.unmodifiableMap(byCode);
    this.tracks = tracks;
  }

  /**
   * Loads the stations, lines and drawn tracks from the classpath.
   *
   * @param mapper the JSON reader
   * @return the router
   * @throws UncheckedIOException a resource is missing or malformed
   */
  static IdfRouter load(ObjectMapper mapper) {
    try (InputStream stationsInput = RailGraph.openResource(DATA + "idf-stations.json");
        InputStream linesInput = RailGraph.openResource(DATA + "idf-lines.json");
        InputStream networkInput = RailGraph.openResource(DATA + "idf-network.geojson")) {
      List<Station> stations = mapper.readValue(stationsInput, new TypeReference<>() {});
      List<Line> lines = mapper.readValue(linesInput, new TypeReference<>() {});
      return new IdfRouter(stations, lines, readTracks(mapper.readTree(networkInput)));
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }

  private static Map<String, List<List<Coord>>> readTracks(JsonNode network) {
    var tracks = new LinkedHashMap<String, List<List<Coord>>>();
    for (JsonNode feature : network.path("features")) {
      if (!"LineString".equals(feature.path("geometry").path("type").asText())) {
        continue;
      }
      var polyline = new ArrayList<Coord>();
      for (JsonNode position : feature.path("geometry").path("coordinates")) {
        polyline.add(new Coord(position.get(0).asDouble(), position.get(1).asDouble()));
      }
      tracks
          .computeIfAbsent(feature.path("properties").path("line").asText(), k -> new ArrayList<>())
          .add(List.copyOf(polyline));
    }
    return tracks;
  }

  /**
   * Plans a journey along a line.
   *
   * @param fromId the departure station
   * @param toId the arrival station
   * @param lineCode the line, or {@code null} for the first line of the departure station that also
   *     serves the arrival station
   * @param trainType the kind of train, which must be the one running on the line
   * @return the planned route
   * @throws RailhunterException a station is unknown, both are the same, the line is missing,
   *     unknown, does not serve both stations or does not carry that kind of train, or the track
   *     does not link them
   */
  PlannedRoute route(String fromId, String toId, @Nullable String lineCode, TrainType trainType) {
    Station from = stationsById.get(fromId);
    Station to = stationsById.get(toId);
    if (from == null || to == null) {
      throw new RailhunterException(Reason.STATION_NOT_FOUND);
    }
    if (fromId.equals(toId)) {
      throw new RailhunterException(Reason.SAME_STATION);
    }

    String code = lineCode != null ? lineCode : firstCommonLine(from, to);
    Line line = code == null ? null : linesByCode.get(code);
    if (line == null
        || !from.lines().contains(line.code())
        || !to.lines().contains(line.code())
        || line.mode() != trainType) {
      throw new RailhunterException(Reason.LINE_MISMATCH);
    }

    LineGraph graph = lineGraph(line.code());
    Integer startNode = graph.stationNodes().get(fromId);
    Integer targetNode = graph.stationNodes().get(toId);
    if (startNode == null || targetNode == null) {
      throw new RailhunterException(Reason.NO_ROUTE);
    }

    int n = graph.nodes().size();
    var dist = new double[n];
    Arrays.fill(dist, Double.POSITIVE_INFINITY);
    var prev = new int[n];
    Arrays.fill(prev, -1);
    var visited = new boolean[n];
    dist[startNode] = 0.0;
    while (true) {
      int u = -1;
      double minD = Double.POSITIVE_INFINITY;
      for (int i = 0; i < n; i++) {
        if (!visited[i] && dist[i] < minD) {
          minD = dist[i];
          u = i;
        }
      }
      if (u == -1 || u == targetNode) {
        break;
      }
      visited[u] = true;
      for (Edge edge : graph.adjacency().get(u)) {
        if (visited[edge.to()]) {
          continue;
        }
        double alt = dist[u] + edge.meters();
        if (alt < dist[edge.to()]) {
          dist[edge.to()] = alt;
          prev[edge.to()] = u;
        }
      }
    }
    if (Double.isInfinite(dist[targetNode])) {
      throw new RailhunterException(Reason.NO_ROUTE);
    }

    var reversed = new ArrayList<List<Double>>();
    int current = targetNode;
    while (current != -1) {
      Coord node = graph.nodes().get(current);
      reversed.add(List.of(node.lon(), node.lat()));
      if (current == startNode) {
        break;
      }
      current = prev[current];
    }
    Collections.reverse(reversed);
    double distanceKm = Math.round((dist[targetNode] / 1000.0) * 10.0) / 10.0;
    return new PlannedRoute(from.name(), to.name(), line.code(), distanceKm, List.copyOf(reversed));
  }

  private static @Nullable String firstCommonLine(Station from, Station to) {
    for (String line : from.lines()) {
      if (to.lines().contains(line)) {
        return line;
      }
    }
    return null;
  }

  private LineGraph lineGraph(String lineCode) {
    return lineGraphs.computeIfAbsent(lineCode, this::buildLineGraph);
  }

  private LineGraph buildLineGraph(String lineCode) {
    List<List<Coord>> polylines = tracks.get(lineCode);
    if (polylines == null || polylines.isEmpty()) {
      throw new RailhunterException(Reason.LINE_MISMATCH);
    }
    var nodes = new ArrayList<Coord>();
    var adjacency = new ArrayList<List<Edge>>();
    for (List<Coord> coords : polylines) {
      for (int i = 0; i < coords.size() - 1; i++) {
        int u = nodeFor(coords.get(i), nodes, adjacency);
        int v = nodeFor(coords.get(i + 1), nodes, adjacency);
        double d = meters(coords.get(i), coords.get(i + 1));
        adjacency.get(u).add(new Edge(v, d));
        adjacency.get(v).add(new Edge(u, d));
      }
    }

    var stationNodes = new HashMap<String, Integer>();
    for (Station station : stations) {
      if (!station.lines().contains(lineCode)) {
        continue;
      }
      var position = new Coord(station.lon(), station.lat());
      int bestNode = -1;
      double bestDistance = Double.POSITIVE_INFINITY;
      for (int i = 0; i < nodes.size(); i++) {
        double d = meters(nodes.get(i), position);
        if (d < bestDistance) {
          bestDistance = d;
          bestNode = i;
        }
      }
      if (bestNode != -1 && bestDistance < STATION_SNAP_METERS) {
        stationNodes.put(station.id(), bestNode);
      }
    }
    return new LineGraph(List.copyOf(nodes), List.copyOf(adjacency), Map.copyOf(stationNodes));
  }

  /**
   * The node within 25 metres of the position, created at the rounded position if there is none.
   */
  private static int nodeFor(Coord position, List<Coord> nodes, List<List<Edge>> adjacency) {
    for (int i = 0; i < nodes.size(); i++) {
      if (meters(nodes.get(i), position) < NODE_SNAP_METERS) {
        return i;
      }
    }
    nodes.add(new Coord(RailGraph.round5(position.lon()), RailGraph.round5(position.lat())));
    adjacency.add(new ArrayList<>());
    return nodes.size() - 1;
  }

  private static double meters(Coord a, Coord b) {
    return RailGraph.hypot(
        (a.lon() - b.lon()) * METERS_PER_DEGREE_LON, (a.lat() - b.lat()) * METERS_PER_DEGREE_LAT);
  }
}
