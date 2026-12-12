package fr.schwager.apps.railhunter.routing;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;

import com.fasterxml.jackson.databind.ObjectMapper;
import fr.schwager.apps.railhunter.entity.Network;
import fr.schwager.apps.railhunter.entity.TrainType;
import fr.schwager.apps.railhunter.exception.RailhunterException;
import fr.schwager.apps.railhunter.exception.RailhunterException.Reason;
import fr.schwager.apps.railhunter.routing.RoutePlanner.RouteRequest;
import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** Choice of the network and refusals of the Ile-de-France one, on the shipped railway data. */
class DefaultRoutePlannerTest {

  private static final String CHATELET = "idf-chatelet";
  private static final String BASTILLE = "idf-bastille";
  private static final String ABBESSES = "idf-abbesses";

  private final DefaultRoutePlanner planner = new DefaultRoutePlanner(new ObjectMapper());

  @Test
  @DisplayName("without a line, the first one serving both stations is followed")
  void picks_the_first_common_line() {
    var route = planner.plan(idf(CHATELET, BASTILLE, TrainType.METRO, null));

    assertThat(route.lineCode()).isEqualTo("METRO 1");
    assertThat(route.distanceKm()).isPositive();
  }

  @Test
  @DisplayName("a train of the other network is refused")
  void refuses_a_train_of_the_other_network() {
    assertRefused(idf(CHATELET, BASTILLE, TrainType.TGV, null), Reason.TRAIN_TYPE_MISMATCH);
  }

  @Test
  @DisplayName("a line that does not serve both stations is refused, and so is an unknown one")
  void refuses_a_line_that_does_not_fit() {
    assertRefused(idf(CHATELET, BASTILLE, TrainType.METRO, "METRO 12"), Reason.LINE_MISMATCH);
    assertRefused(idf(CHATELET, BASTILLE, TrainType.METRO, "METRO 99"), Reason.LINE_MISMATCH);
    assertRefused(idf(ABBESSES, BASTILLE, TrainType.METRO, null), Reason.LINE_MISMATCH);
  }

  @Test
  @DisplayName("a train type that is not the one of the line is refused")
  void refuses_a_type_that_is_not_the_one_of_the_line() {
    assertRefused(idf(CHATELET, BASTILLE, TrainType.RER, "METRO 1"), Reason.LINE_MISMATCH);
  }

  @Test
  @DisplayName("unknown and identical stations are refused")
  void refuses_unknown_and_identical_stations() {
    assertRefused(idf("nowhere", BASTILLE, TrainType.METRO, null), Reason.STATION_NOT_FOUND);
    assertRefused(idf(BASTILLE, BASTILLE, TrainType.METRO, null), Reason.SAME_STATION);
  }

  private void assertRefused(RouteRequest request, Reason reason) {
    assertThatExceptionOfType(RailhunterException.class)
        .isThrownBy(() -> planner.plan(request))
        .extracting(RailhunterException::reason)
        .isEqualTo(reason);
  }

  private static RouteRequest idf(
      String fromId, String toId, TrainType type, @Nullable String lineCode) {
    return new RouteRequest(Network.IDF, fromId, toId, type, lineCode);
  }
}
