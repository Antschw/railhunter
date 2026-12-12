package fr.schwager.apps.railhunter.routing;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.offset;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.databind.ObjectMapper;
import fr.schwager.apps.railhunter.entity.Network;
import fr.schwager.apps.railhunter.entity.TrainType;
import fr.schwager.apps.railhunter.routing.RoutePlanner.PlannedRoute;
import fr.schwager.apps.railhunter.routing.RoutePlanner.RouteRequest;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

@DisplayName("Routes of the prototype replayed on the shipped railway data")
class ReferenceRoutesTest {

  private static final double DISTANCE_TOLERANCE_KM = 0.1 + 1e-9;
  private static final double COORDINATE_TOLERANCE_DEGREES = 1e-4;

  @JsonIgnoreProperties(ignoreUnknown = true)
  record NationalReference(
      String fromId,
      String toId,
      TrainType trainType,
      double distanceKm,
      int points,
      List<List<Double>> path) {}

  @JsonIgnoreProperties(ignoreUnknown = true)
  record IdfReference(
      String fromId,
      String toId,
      String lineCode,
      double distanceKm,
      int points,
      List<List<Double>> path) {}

  @JsonIgnoreProperties(ignoreUnknown = true)
  record References(List<NationalReference> national, List<IdfReference> idf) {}

  private static final ObjectMapper MAPPER = new ObjectMapper();
  private static DefaultRoutePlanner planner;
  private static References references;
  private static Map<String, TrainType> lineModes;

  @BeforeAll
  static void load_the_planner_and_the_references() throws IOException {
    planner = new DefaultRoutePlanner(MAPPER);
    try (InputStream input =
        ReferenceRoutesTest.class.getResourceAsStream("/railhunter/reference-routes.json")) {
      references = MAPPER.readValue(input, References.class);
    }
    try (InputStream input =
        ReferenceRoutesTest.class.getResourceAsStream("/railhunter/data/idf-lines.json")) {
      lineModes =
          MAPPER.readTree(input).findParents("code").stream()
              .collect(
                  Collectors.toMap(
                      line -> line.get("code").asText(),
                      line -> TrainType.valueOf(line.get("mode").asText())));
    }
  }

  @Test
  @DisplayName("national routes have the distance and the shape of the prototype")
  void national_routes_match_the_prototype() {
    assertThat(references.national()).isNotEmpty();
    var checks = new ArrayList<Boolean>();
    for (NationalReference reference : references.national()) {
      PlannedRoute route =
          planner.plan(
              new RouteRequest(
                  Network.NATIONAL,
                  reference.fromId(),
                  reference.toId(),
                  reference.trainType(),
                  null));
      assertThat(route.distanceKm())
          .as("distance of %s", reference)
          .isCloseTo(reference.distanceKm(), offset(DISTANCE_TOLERANCE_KM));
      checks.add(route.path().size() == reference.points());
      assertEndPoints(reference.path(), route.path(), reference.toString());
    }
    assertThat(ratio(checks)).isEqualTo(1.0);
  }

  @Test
  @DisplayName("Ile-de-France routes have the distance and the shape of the prototype")
  void idf_routes_match_the_prototype() {
    assertThat(references.idf()).isNotEmpty();
    var checks = new ArrayList<Boolean>();
    for (IdfReference reference : references.idf()) {
      PlannedRoute route =
          planner.plan(
              new RouteRequest(
                  Network.IDF,
                  reference.fromId(),
                  reference.toId(),
                  lineModes.get(reference.lineCode()),
                  reference.lineCode()));
      assertThat(route.lineCode()).isEqualTo(reference.lineCode());
      assertThat(route.distanceKm())
          .as("distance of %s", reference)
          .isCloseTo(reference.distanceKm(), offset(DISTANCE_TOLERANCE_KM));
      checks.add(route.path().size() == reference.points());
      assertEndPoints(reference.path(), route.path(), reference.toString());
    }
    assertThat(ratio(checks)).isEqualTo(1.0);
  }

  private static double ratio(List<Boolean> checks) {
    return checks.stream().filter(Boolean::booleanValue).count() / (double) checks.size();
  }

  private static void assertEndPoints(
      List<List<Double>> expected, List<List<Double>> actual, String description) {
    if (expected == null) {
      return;
    }
    assertThat(actual).as("path of %s", description).isNotEmpty();
    assertSamePosition(expected.getFirst(), actual.getFirst(), description);
    assertSamePosition(expected.getLast(), actual.getLast(), description);
  }

  private static void assertSamePosition(
      List<Double> expected, List<Double> actual, String description) {
    assertThat(actual.get(0))
        .as("longitude of %s", description)
        .isCloseTo(expected.get(0), offset(COORDINATE_TOLERANCE_DEGREES));
    assertThat(actual.get(1))
        .as("latitude of %s", description)
        .isCloseTo(expected.get(1), offset(COORDINATE_TOLERANCE_DEGREES));
  }
}
