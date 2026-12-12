package fr.schwager.apps.railhunter.routing;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.assertj.core.api.Assertions.offset;

import fr.schwager.apps.railhunter.routing.RailGraph.Coord;
import fr.schwager.apps.railhunter.routing.RailGraph.VarintReader;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

@DisplayName("RailGraph")
class RailGraphTest {

  private static VarintReader reader(int... bytes) {
    var data = new byte[bytes.length];
    for (int i = 0; i < bytes.length; i++) {
      data[i] = (byte) bytes[i];
    }
    return new VarintReader(new ByteArrayInputStream(data));
  }

  private static void unsigned(ByteArrayOutputStream out, long value) {
    long rest = value;
    do {
      int low = (int) (rest & 0x7F);
      rest >>>= 7;
      out.write(rest != 0 ? low | 0x80 : low);
    } while (rest != 0);
  }

  private static long zigzag(long value) {
    return value >= 0 ? value * 2 : -value * 2 - 1;
  }

  @Nested
  @DisplayName("varint reader")
  class Varints {

    @Test
    @DisplayName("reads a one byte value")
    void reads_a_one_byte_value() throws IOException {
      assertThat(reader(0x00).readUnsigned()).isZero();
      assertThat(reader(0x7F).readUnsigned()).isEqualTo(127);
    }

    @Test
    @DisplayName("reads a multi byte value")
    void reads_a_multi_byte_value() throws IOException {
      assertThat(reader(0xAC, 0x02).readUnsigned()).isEqualTo(300);
    }

    @Test
    @DisplayName("reads consecutive values")
    void reads_consecutive_values() throws IOException {
      var values = reader(0x01, 0xAC, 0x02, 0x00);

      assertThat(values.readUnsigned()).isEqualTo(1);
      assertThat(values.readUnsigned()).isEqualTo(300);
      assertThat(values.readUnsigned()).isZero();
    }

    @Test
    @DisplayName("reads the largest 64 bit value")
    void reads_the_largest_64_bit_value() throws IOException {
      var reader = reader(0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0x01);

      assertThat(reader.readUnsigned()).isEqualTo(-1L);
    }

    @Test
    @DisplayName("refuses a value wider than 64 bits")
    void refuses_a_value_wider_than_64_bits() {
      var reader = reader(0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0x02);

      assertThatExceptionOfType(IOException.class).isThrownBy(reader::readUnsigned);
    }

    @Test
    @DisplayName("refuses a truncated value")
    void refuses_a_truncated_value() {
      var reader = reader(0x80);

      assertThatExceptionOfType(EOFException.class).isThrownBy(reader::readUnsigned);
    }

    @Test
    @DisplayName("decodes zigzag values")
    void decodes_zigzag_values() {
      assertThat(RailGraph.decodeZigZag(0)).isZero();
      assertThat(RailGraph.decodeZigZag(1)).isEqualTo(-1);
      assertThat(RailGraph.decodeZigZag(2)).isEqualTo(1);
      assertThat(RailGraph.decodeZigZag(3)).isEqualTo(-2);
      assertThat(RailGraph.decodeZigZag(zigzag(-1_234_567_890_123L)))
          .isEqualTo(-1_234_567_890_123L);
    }
  }

  @Nested
  @DisplayName("loading")
  class Loading {

    @Test
    @DisplayName("builds the nodes, the edges and their weights")
    void builds_the_nodes_the_edges_and_their_weights() throws IOException {
      var out = new ByteArrayOutputStream();
      unsigned(out, 2);
      unsigned(out, zigzag(20_000_000));
      unsigned(out, zigzag(480_000_000));
      unsigned(out, zigzag(10_000));
      unsigned(out, zigzag(-5_000));
      unsigned(out, 1);
      unsigned(out, zigzag(1) * 4 + RailGraph.KIND_LGV);
      unsigned(out, 2);
      unsigned(out, zigzag(-1) * 4 + RailGraph.KIND_STATION);
      unsigned(out, 1234);
      unsigned(out, zigzag(-1) * 4 + RailGraph.KIND_JUNCTION);

      RailGraph graph = RailGraph.load(new ByteArrayInputStream(out.toByteArray()));

      assertThat(graph.nodeCount()).isEqualTo(2);
      assertThat(graph.lon).containsExactly(2.0, 2.001);
      assertThat(graph.lat[0]).isEqualTo(48.0);
      assertThat(graph.lat[1]).isCloseTo(47.9995, offset(1e-9));
      assertThat(graph.edgeStart).containsExactly(0, 1, 3);
      assertThat(graph.edgeTarget).containsExactly(1, 0, 0);
      assertThat(graph.edgeKind)
          .containsExactly(RailGraph.KIND_LGV, RailGraph.KIND_STATION, RailGraph.KIND_JUNCTION);
      double between = RailGraph.haversineMeters(2.0, 48.0, 2.001, 47.9995);
      assertThat(graph.edgeWeight[0]).isEqualTo(between);
      assertThat(graph.edgeWeight[1]).isEqualTo(12.34);
      assertThat(graph.edgeWeight[2])
          .isEqualTo(RailGraph.haversineMeters(2.001, 47.9995, 2.0, 48.0));
    }

    @Test
    @DisplayName("refuses an edge that leaves the graph")
    void refuses_an_edge_that_leaves_the_graph() {
      var out = new ByteArrayOutputStream();
      unsigned(out, 1);
      unsigned(out, 0);
      unsigned(out, 0);
      unsigned(out, 1);
      unsigned(out, zigzag(5) * 4);

      assertThatExceptionOfType(IOException.class)
          .isThrownBy(() -> RailGraph.load(new ByteArrayInputStream(out.toByteArray())));
    }

    @Test
    @DisplayName("refuses a truncated stream")
    void refuses_a_truncated_stream() {
      var out = new ByteArrayOutputStream();
      unsigned(out, 3);
      unsigned(out, 0);

      assertThatExceptionOfType(IOException.class)
          .isThrownBy(() -> RailGraph.load(new ByteArrayInputStream(out.toByteArray())));
    }
  }

  @Nested
  @DisplayName("geometry")
  class Geometry {

    @Test
    @DisplayName("measures a great circle distance")
    void measures_a_great_circle_distance() {
      assertThat(RailGraph.haversineMeters(0, 0, 0, 1)).isCloseTo(111_194.9, offset(0.1));
      assertThat(RailGraph.haversineMeters(2.3, 48.8, 2.3, 48.8)).isZero();
    }

    @Test
    @DisplayName("computes a hypotenuse")
    void computes_a_hypotenuse() {
      assertThat(RailGraph.hypot(3, 4)).isEqualTo(5.0);
      assertThat(RailGraph.hypot(-3, 4)).isEqualTo(5.0);
      assertThat(RailGraph.hypot(0, 0)).isZero();
      assertThat(RailGraph.hypot(0, -7)).isEqualTo(7.0);
      assertThat(RailGraph.hypot(Double.NaN, 1)).isNaN();
      assertThat(RailGraph.hypot(Double.NaN, Double.POSITIVE_INFINITY)).isInfinite();
    }

    @Test
    @DisplayName("rounds a coordinate to five decimals, half away from zero")
    void rounds_a_coordinate_to_five_decimals_half_away_from_zero() {
      assertThat(RailGraph.round5(2.123456)).isEqualTo(2.12346);
      assertThat(RailGraph.round5(-2.123456)).isEqualTo(-2.12346);
      assertThat(RailGraph.round5(48.5)).isEqualTo(48.5);
      assertThat(RailGraph.round5(0.0000001)).isZero();
    }

    @Test
    @DisplayName("keeps a line of fewer than three points as it is")
    void keeps_a_line_of_fewer_than_three_points_as_it_is() {
      var two = List.of(new Coord(2.0, 48.0), new Coord(2.1, 48.1));

      assertThat(RailGraph.simplify(two, 16)).isEqualTo(two);
      assertThat(RailGraph.simplify(List.of(), 16)).isEmpty();
    }

    @Test
    @DisplayName("drops the points that stay within the tolerance of the line")
    void drops_the_points_that_stay_within_the_tolerance_of_the_line() {
      var line = new ArrayList<Coord>();
      for (int i = 0; i <= 10; i++) {
        line.add(new Coord(2.0 + i * 0.001, 48.0 + (i == 5 ? 0.00005 : 0.0)));
      }

      assertThat(RailGraph.simplify(line, 16)).containsExactly(line.getFirst(), line.getLast());
    }

    @Test
    @DisplayName("keeps the points that leave the line by more than the tolerance")
    void keeps_the_points_that_leave_the_line_by_more_than_the_tolerance() {
      var start = new Coord(2.0, 48.0);
      var corner = new Coord(2.01, 48.01);
      var end = new Coord(2.02, 48.0);
      var line = List.of(start, new Coord(2.005, 48.005), corner, new Coord(2.015, 48.005), end);

      assertThat(RailGraph.simplify(line, 16)).containsExactly(start, corner, end);
    }

    @Test
    @DisplayName("is not fooled by a path that comes back to its start")
    void is_not_fooled_by_a_path_that_comes_back_to_its_start() {
      var start = new Coord(2.0, 48.0);
      var far = new Coord(2.0, 48.1);
      var line = List.of(start, far, start);

      assertThat(RailGraph.simplify(line, 16)).containsExactly(start, far, start);
    }
  }
}
