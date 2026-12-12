package fr.schwager.apps.railhunter.routing;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;

import fr.schwager.apps.railhunter.entity.TrainType;
import fr.schwager.apps.railhunter.exception.RailhunterException;
import fr.schwager.apps.railhunter.exception.RailhunterException.Reason;
import fr.schwager.apps.railhunter.routing.NationalRouter.Service;
import fr.schwager.apps.railhunter.routing.NationalRouter.Station;
import fr.schwager.apps.railhunter.routing.RoutePlanner.PlannedRoute;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * Routes on a small synthetic network: a classic track A - n0 - n1 - n3 - B along a parallel, a
 * high-speed detour n0 - n2 - n3, a checkpoint station V hanging on n2, and an isolated station.
 */
@DisplayName("NationalRouter")
class NationalRouterTest {

  private static final double[][] POSITIONS = {
    {0.0, 45.0}, // 0: n0
    {0.1, 45.0}, // 1: n1
    {0.1, 45.05}, // 2: n2
    {0.2, 45.0}, // 3: n3
    {-0.001, 45.0}, // 4: station A
    {0.201, 45.0}, // 5: station B
    {0.1, 45.051}, // 6: station V
    {0.0, 44.0}, // 7: station D, isolated
  };

  private final NationalRouter router = new NationalRouter(graph(), stations(), services());

  private static RailGraph graph() {
    var edges = new ArrayList<int[]>();
    undirected(edges, 0, 1, RailGraph.KIND_RAIL, -1);
    undirected(edges, 1, 3, RailGraph.KIND_RAIL, -1);
    undirected(edges, 0, 2, RailGraph.KIND_LGV, -1);
    undirected(edges, 2, 3, RailGraph.KIND_LGV, -1);
    undirected(edges, 4, 0, RailGraph.KIND_STATION, 100);
    undirected(edges, 5, 3, RailGraph.KIND_STATION, 100);
    undirected(edges, 6, 2, RailGraph.KIND_STATION, 100);

    int n = POSITIONS.length;
    var lon = new double[n];
    var lat = new double[n];
    for (int i = 0; i < n; i++) {
      lon[i] = POSITIONS[i][0];
      lat[i] = POSITIONS[i][1];
    }
    var start = new int[n + 1];
    var target = new int[edges.size()];
    var kind = new byte[edges.size()];
    var weight = new double[edges.size()];
    int index = 0;
    for (int node = 0; node < n; node++) {
      start[node] = index;
      for (int[] edge : edges) {
        if (edge[0] == node) {
          target[index] = edge[1];
          kind[index] = (byte) edge[2];
          weight[index] =
              edge[3] >= 0
                  ? edge[3]
                  : RailGraph.haversineMeters(lon[node], lat[node], lon[edge[1]], lat[edge[1]]);
          index++;
        }
      }
    }
    start[n] = index;
    return new RailGraph(lon, lat, start, target, kind, weight);
  }

  private static void undirected(List<int[]> edges, int a, int b, byte kind, int weight) {
    edges.add(new int[] {a, b, kind, weight});
    edges.add(new int[] {b, a, kind, weight});
  }

  private static List<Station> stations() {
    var all = List.of("TGV:X", "TER:Y", "NIGHT_TRAIN:Z");
    return List.of(
        new Station("A", 4, "Alpha", all),
        new Station("B", 5, "Bravo", all),
        new Station("V", 6, "Victor", List.of("NIGHT_TRAIN:Z")),
        new Station("D", 7, "Delta", List.of("TER:Y", "TER:RFN-1")));
  }

  private static List<Service> services() {
    return List.of(
        new Service("NIGHT_TRAIN:Z", "Night", List.of("A", "V", "B"), List.of("V")),
        new Service("NIGHT_TRAIN:Z", "Ignored duplicate", List.of("A", "B"), List.of()));
  }

  private static double meters(int a, int b) {
    return RailGraph.haversineMeters(
        POSITIONS[a][0], POSITIONS[a][1], POSITIONS[b][0], POSITIONS[b][1]);
  }

  private static double km(double meters) {
    return Math.round(meters / 100.0) / 10.0;
  }

  private static List<List<Double>> positions(int... nodes) {
    var path = new ArrayList<List<Double>>();
    for (int node : nodes) {
      path.add(List.of(POSITIONS[node][0], POSITIONS[node][1]));
    }
    return path;
  }

  private void assertRefused(String from, String to, TrainType type, Reason reason) {
    assertThatExceptionOfType(RailhunterException.class)
        .isThrownBy(() -> router.route(from, to, type))
        .satisfies(e -> assertThat(e.reason()).isEqualTo(reason));
  }

  @Test
  @DisplayName("a TGV takes the high-speed detour, which is longer but cheaper")
  void a_tgv_takes_the_high_speed_detour() {
    PlannedRoute route = router.route("A", "B", TrainType.TGV);

    assertThat(route.fromName()).isEqualTo("Alpha");
    assertThat(route.toName()).isEqualTo("Bravo");
    assertThat(route.lineCode()).isNull();
    assertThat(route.distanceKm()).isEqualTo(km(200 + meters(0, 2) + meters(2, 3)));
    assertThat(route.path()).isEqualTo(positions(4, 0, 2, 3, 5));
  }

  @Test
  @DisplayName("a TER avoids the high-speed line")
  void a_ter_avoids_the_high_speed_line() {
    PlannedRoute route = router.route("A", "B", TrainType.TER);

    assertThat(route.distanceKm()).isEqualTo(km(200 + meters(0, 1) + meters(1, 3)));
    assertThat(route.path()).isEqualTo(positions(4, 5));
  }

  @Test
  @DisplayName("a service with a checkpoint goes through it, in both directions")
  void a_service_with_a_checkpoint_goes_through_it() {
    double expected = km(200 + meters(0, 2) + meters(2, 3));

    PlannedRoute forward = router.route("A", "B", TrainType.NIGHT_TRAIN);
    PlannedRoute backward = router.route("B", "A", TrainType.NIGHT_TRAIN);

    assertThat(forward.distanceKm()).isEqualTo(expected);
    assertThat(forward.path()).isEqualTo(positions(4, 0, 2, 3, 5));
    assertThat(backward.distanceKm()).isEqualTo(expected);
    assertThat(backward.path()).isEqualTo(positions(5, 3, 2, 0, 4));
  }

  @Test
  @DisplayName("a checkpoint is ignored when the journey ends at it")
  void a_checkpoint_is_ignored_when_the_journey_ends_at_it() {
    PlannedRoute route = router.route("A", "V", TrainType.NIGHT_TRAIN);

    assertThat(route.toName()).isEqualTo("Victor");
    assertThat(route.distanceKm()).isEqualTo(km(200 + meters(0, 2)));
  }

  @Test
  @DisplayName("an unknown station is refused, even when both ids are equal")
  void an_unknown_station_is_refused_even_when_both_ids_are_equal() {
    assertRefused("A", "nowhere", TrainType.TGV, Reason.STATION_NOT_FOUND);
    assertRefused("nowhere", "B", TrainType.TGV, Reason.STATION_NOT_FOUND);
    assertRefused("nowhere", "nowhere", TrainType.TGV, Reason.STATION_NOT_FOUND);
  }

  @Test
  @DisplayName("the same station twice is refused")
  void the_same_station_twice_is_refused() {
    assertRefused("A", "A", TrainType.TGV, Reason.SAME_STATION);
  }

  @Test
  @DisplayName("two stations without a shared service of that kind are refused")
  void two_stations_without_a_shared_service_of_that_kind_are_refused() {
    assertRefused("A", "B", TrainType.INTERCITES, Reason.NO_DIRECT_SERVICE);
    assertRefused("A", "V", TrainType.TGV, Reason.NO_DIRECT_SERVICE);
    assertRefused("V", "A", TrainType.TER, Reason.NO_DIRECT_SERVICE);
    assertRefused("A", "D", TrainType.TGV, Reason.NO_DIRECT_SERVICE);
  }

  @Test
  @DisplayName("stations that the tracks do not link are refused")
  void stations_that_the_tracks_do_not_link_are_refused() {
    assertRefused("A", "D", TrainType.TER, Reason.NO_ROUTE);
  }

  @Test
  @DisplayName("counts the nodes of the graph")
  void counts_the_nodes_of_the_graph() {
    assertThat(router.nodeCount()).isEqualTo(POSITIONS.length);
  }
}
