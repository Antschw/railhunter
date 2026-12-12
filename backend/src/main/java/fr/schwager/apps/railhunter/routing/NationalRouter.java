package fr.schwager.apps.railhunter.routing;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.core.type.TypeReference;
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
import java.util.List;
import java.util.Map;
import java.util.zip.GZIPInputStream;
import org.jspecify.annotations.Nullable;

/**
 * Plans journeys on the French national network: the cheapest track path between two stations,
 * given the kind of train, through the corridor checkpoints of the direct service that links them.
 *
 * <p>Instances are immutable and safe to share between threads.
 */
final class NationalRouter {

  private static final String DATA = "railhunter/data/";
  private static final double LGV_COST_FOR_TGV = 0.42;
  private static final double LGV_COST_FOR_OTHERS = 18.0;
  private static final double JUNCTION_COST = 1.5;
  private static final double REVERSAL_PENALTY_METERS = 50_000.0;
  private static final double REVERSAL_MIN_STEP_DEGREES = 0.0001;
  private static final double REVERSAL_MAX_COSINE = -0.5;
  private static final double SIMPLIFY_TOLERANCE_METERS = 16.0;

  /**
   * A station of the national graph.
   *
   * @param id the station identifier
   * @param node the graph node of the station
   * @param name the station name
   * @param services the identifiers of the direct services stopping there, such as {@code TGV:X}
   */
  @JsonIgnoreProperties(ignoreUnknown = true)
  record Station(String id, int node, String name, List<String> services) {}

  /**
   * A direct service of the national network.
   *
   * @param id the service identifier
   * @param label the human readable name of the service
   * @param stationIds the stations served in travel order, {@code null} where one is unknown
   * @param viaIds the corridor checkpoints, in travel order
   */
  @JsonIgnoreProperties(ignoreUnknown = true)
  record Service(String id, String label, List<@Nullable String> stationIds, List<String> viaIds) {}

  private record Path(double distanceMeters, int[] nodes) {}

  private final RailGraph graph;
  private final Map<String, Station> stationsById;
  private final Map<String, Service> servicesById;

  /**
   * Creates a router.
   *
   * @param graph the track graph
   * @param stations the stations anchored in the graph
   * @param services the direct services; the first one wins when an identifier is repeated
   */
  NationalRouter(RailGraph graph, List<Station> stations, List<Service> services) {
    this.graph = graph;
    var byId = new HashMap<String, Station>();
    for (Station station : stations) {
      byId.put(station.id(), station);
    }
    this.stationsById = Collections.unmodifiableMap(byId);
    var servicesMap = new HashMap<String, Service>();
    for (Service service : services) {
      servicesMap.putIfAbsent(service.id(), service);
    }
    this.servicesById = Collections.unmodifiableMap(servicesMap);
  }

  /**
   * Loads the national graph, stations and services from the classpath.
   *
   * @param mapper the JSON reader
   * @return the router
   * @throws UncheckedIOException a resource is missing or malformed
   */
  static NationalRouter load(ObjectMapper mapper) {
    try (InputStream graphInput = RailGraph.openResource(DATA + "national-graph.bin.gz");
        InputStream stationsInput = RailGraph.openResource(DATA + "national-graph-stations.json");
        InputStream servicesInput = RailGraph.openResource(DATA + "national-services.json")) {
      RailGraph graph = RailGraph.load(new GZIPInputStream(graphInput));
      List<Station> stations = mapper.readValue(stationsInput, new TypeReference<>() {});
      List<Service> services = mapper.readValue(servicesInput, new TypeReference<>() {});
      return new NationalRouter(graph, stations, services);
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }

  /**
   * Returns the number of nodes of the track graph.
   *
   * @return the node count
   */
  int nodeCount() {
    return graph.nodeCount();
  }

  /**
   * Plans a direct journey.
   *
   * @param fromId the departure station
   * @param toId the arrival station
   * @param trainType the kind of national train
   * @return the planned route
   * @throws RailhunterException a station is unknown, both are the same, no direct service of that
   *     kind links them, or the tracks do not
   */
  PlannedRoute route(String fromId, String toId, TrainType trainType) {
    Station from = stationsById.get(fromId);
    Station to = stationsById.get(toId);
    if (from == null || to == null) {
      throw new RailhunterException(Reason.STATION_NOT_FOUND);
    }
    if (fromId.equals(toId)) {
      throw new RailhunterException(Reason.SAME_STATION);
    }
    List<String> shared = sharedServices(from, to, trainType);
    if (shared.isEmpty()) {
      throw new RailhunterException(Reason.NO_DIRECT_SERVICE);
    }
    Service service = servicesById.get(shared.getFirst());

    Path result = null;
    if (service != null && !service.viaIds().isEmpty()) {
      List<Station> activeVias = activeVias(service, from, to);
      if (!activeVias.isEmpty()) {
        var waypoints = new int[activeVias.size() + 2];
        waypoints[0] = from.node();
        for (int i = 0; i < activeVias.size(); i++) {
          waypoints[i + 1] = throughNode(activeVias.get(i).node());
        }
        waypoints[waypoints.length - 1] = to.node();
        result = shortestPathViaWaypoints(waypoints, trainType);
      }
    }
    if (result == null) {
      result = shortestPath(from.node(), to.node(), trainType, -1);
    }
    if (result == null) {
      throw new RailhunterException(Reason.NO_ROUTE);
    }

    var points = new ArrayList<Coord>(result.nodes().length);
    for (int node : result.nodes()) {
      points.add(new Coord(graph.lon[node], graph.lat[node]));
    }
    var path = new ArrayList<List<Double>>();
    for (Coord point : RailGraph.simplify(points, SIMPLIFY_TOLERANCE_METERS)) {
      path.add(List.of(RailGraph.round5(point.lon()), RailGraph.round5(point.lat())));
    }
    double distanceKm = Math.round(result.distanceMeters() / 100.0) / 10.0;
    return new PlannedRoute(from.name(), to.name(), null, distanceKm, List.copyOf(path));
  }

  /** The services of the given kind that stop at both stations, named corridors first. */
  private static List<String> sharedServices(Station from, Station to, TrainType trainType) {
    String prefix = trainType.name() + ":";
    List<String> fromServices = from.services().stream().filter(s -> s.startsWith(prefix)).toList();
    if (fromServices.isEmpty()) {
      return List.of();
    }
    var shared = new ArrayList<String>();
    for (String service : to.services()) {
      if (fromServices.contains(service)) {
        shared.add(service);
      }
    }
    shared.sort((a, b) -> Boolean.compare(a.contains(":RFN-"), b.contains(":RFN-")));
    return shared;
  }

  /** The corridor checkpoints strictly between both stations of the service, in travel order. */
  private List<Station> activeVias(Service service, Station from, Station to) {
    var viaStations = new ArrayList<Station>();
    for (String viaId : service.viaIds()) {
      Station via = stationsById.get(viaId);
      if (via != null && !via.id().equals(from.id()) && !via.id().equals(to.id())) {
        viaStations.add(via);
      }
    }
    int fromOrder = service.stationIds().indexOf(from.id());
    int toOrder = service.stationIds().indexOf(to.id());
    if (fromOrder == -1 || toOrder == -1) {
      return viaStations;
    }
    int min = Math.min(fromOrder, toOrder);
    int max = Math.max(fromOrder, toOrder);
    var active = new ArrayList<Station>();
    for (Station via : viaStations) {
      int order = service.stationIds().indexOf(via.id());
      if (order > min && order < max) {
        active.add(via);
      }
    }
    if (fromOrder > toOrder) {
      Collections.reverse(active);
    }
    return active;
  }

  /** The first neighbour of a station building, a through-track node; the node itself if alone. */
  private int throughNode(int stationNode) {
    int first = graph.edgeStart[stationNode];
    return first < graph.edgeStart[stationNode + 1] ? graph.edgeTarget[first] : stationNode;
  }

  private @Nullable Path shortestPathViaWaypoints(int[] waypoints, TrainType trainType) {
    double total = 0.0;
    var segments = new ArrayList<int[]>();
    int length = 0;
    int incoming = -1;
    for (int i = 1; i < waypoints.length; i++) {
      Path segment = shortestPath(waypoints[i - 1], waypoints[i], trainType, incoming);
      if (segment == null) {
        return null;
      }
      total += segment.distanceMeters();
      int[] nodes = segment.nodes();
      int skip = segments.isEmpty() ? 0 : 1;
      segments.add(Arrays.copyOfRange(nodes, skip, nodes.length));
      length += nodes.length - skip;
      if (nodes.length >= 2) {
        incoming = nodes[nodes.length - 2];
      }
    }
    var all = new int[length];
    int offset = 0;
    for (int[] segment : segments) {
      System.arraycopy(segment, 0, all, offset, segment.length);
      offset += segment.length;
    }
    return new Path(total, all);
  }

  /**
   * Dijkstra on the track graph. TGV favours high-speed lines, other trains avoid them, junctions
   * are costly and a turn back of more than 120 degrees is heavily penalised. The distance is the
   * physical length of the path found, not its cost.
   */
  private @Nullable Path shortestPath(int start, int end, TrainType trainType, int incoming) {
    int n = graph.nodeCount();
    var cost = new double[n];
    Arrays.fill(cost, Double.POSITIVE_INFINITY);
    var trueDistance = new double[n];
    Arrays.fill(trueDistance, Double.POSITIVE_INFINITY);
    var prev = new int[n];
    Arrays.fill(prev, -1);
    var done = new boolean[n];
    var heap = new MinHeap();

    cost[start] = 0.0;
    trueDistance[start] = 0.0;
    heap.push(0.0, start);
    boolean useLgv = trainType == TrainType.TGV;

    while (!heap.isEmpty()) {
      int u = heap.pop();
      double cc = heap.poppedCost();
      if (done[u]) {
        continue;
      }
      done[u] = true;
      if (u == end) {
        break;
      }

      int previousNode = prev[u] != -1 ? prev[u] : (u == start ? incoming : -1);
      double curLon = graph.lon[u];
      double curLat = graph.lat[u];
      for (int e = graph.edgeStart[u]; e < graph.edgeStart[u + 1]; e++) {
        int to = graph.edgeTarget[e];
        if (done[to]) {
          continue;
        }
        double weight = graph.edgeWeight[e];
        double edgeCost = weight;
        byte kind = graph.edgeKind[e];
        if (kind == RailGraph.KIND_LGV) {
          edgeCost = useLgv ? weight * LGV_COST_FOR_TGV : weight * LGV_COST_FOR_OTHERS;
        } else if (kind == RailGraph.KIND_JUNCTION) {
          edgeCost = weight * JUNCTION_COST;
        }

        if (previousNode != -1) {
          double v1x = curLon - graph.lon[previousNode];
          double v1y = curLat - graph.lat[previousNode];
          double v2x = graph.lon[to] - curLon;
          double v2y = graph.lat[to] - curLat;
          double m1 = RailGraph.hypot(v1x, v1y);
          double m2 = RailGraph.hypot(v2x, v2y);
          if (m1 > REVERSAL_MIN_STEP_DEGREES && m2 > REVERSAL_MIN_STEP_DEGREES) {
            double cos = (v1x * v2x + v1y * v2y) / (m1 * m2);
            if (cos < REVERSAL_MAX_COSINE) {
              edgeCost += REVERSAL_PENALTY_METERS;
            }
          }
        }

        double nc = cc + edgeCost;
        if (nc < cost[to]) {
          cost[to] = nc;
          trueDistance[to] = trueDistance[u] + weight;
          prev[to] = u;
          heap.push(nc, to);
        }
      }
    }

    if (Double.isInfinite(cost[end])) {
      return null;
    }
    int length = 0;
    for (int cur = end; cur != -1; cur = prev[cur]) {
      length++;
    }
    var nodes = new int[length];
    int cur = end;
    for (int i = length - 1; i >= 0; i--) {
      nodes[i] = cur;
      cur = prev[cur];
    }
    return new Path(trueDistance[end], nodes);
  }

  /** Binary min-heap of (cost, node) pairs; ties are broken by the order of the sifts. */
  private static final class MinHeap {

    private double[] costs = new double[1024];
    private int[] nodes = new int[1024];
    private int size;
    private double poppedCost;

    boolean isEmpty() {
      return size == 0;
    }

    double poppedCost() {
      return poppedCost;
    }

    void push(double cost, int node) {
      if (size == costs.length) {
        costs = Arrays.copyOf(costs, size * 2);
        nodes = Arrays.copyOf(nodes, size * 2);
      }
      int i = size++;
      costs[i] = cost;
      nodes[i] = node;
      while (i > 0) {
        int p = (i - 1) >> 1;
        if (costs[p] <= costs[i]) {
          break;
        }
        swap(p, i);
        i = p;
      }
    }

    int pop() {
      int top = nodes[0];
      poppedCost = costs[0];
      size--;
      if (size > 0) {
        costs[0] = costs[size];
        nodes[0] = nodes[size];
        int i = 0;
        while (true) {
          int l = i * 2 + 1;
          int r = l + 1;
          int m = i;
          if (l < size && costs[l] < costs[m]) {
            m = l;
          }
          if (r < size && costs[r] < costs[m]) {
            m = r;
          }
          if (m == i) {
            break;
          }
          swap(m, i);
          i = m;
        }
      }
      return top;
    }

    private void swap(int a, int b) {
      double c = costs[a];
      costs[a] = costs[b];
      costs[b] = c;
      int n = nodes[a];
      nodes[a] = nodes[b];
      nodes[b] = n;
    }
  }
}
