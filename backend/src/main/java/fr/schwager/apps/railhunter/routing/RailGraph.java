package fr.schwager.apps.railhunter.routing;

import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * Immutable compressed-sparse-row railway graph loaded from the binary resource format, together
 * with the geometric primitives shared by the routers.
 */
final class RailGraph {

  static final byte KIND_RAIL = 0;
  static final byte KIND_LGV = 1;
  static final byte KIND_JUNCTION = 2;
  static final byte KIND_STATION = 3;

  private static final double EARTH_RADIUS_METERS = 6_371_000.0;
  private static final double METERS_PER_DEGREE_LON_AT_EQUATOR = 111_320.0;
  private static final double METERS_PER_DEGREE_LAT = 110_540.0;

  final double[] lon;
  final double[] lat;
  final int[] edgeStart;
  final int[] edgeTarget;
  final byte[] edgeKind;
  final double[] edgeWeight;

  RailGraph(
      double[] lon,
      double[] lat,
      int[] edgeStart,
      int[] edgeTarget,
      byte[] edgeKind,
      double[] edgeWeight) {
    this.lon = lon;
    this.lat = lat;
    this.edgeStart = edgeStart;
    this.edgeTarget = edgeTarget;
    this.edgeKind = edgeKind;
    this.edgeWeight = edgeWeight;
  }

  /**
   * Returns the number of vertices in this graph.
   *
   * @return the vertex count
   */
  int nodeCount() {
    return lon.length;
  }

  /**
   * Loads a graph from an uncompressed binary stream of unsigned LEB128 varints.
   *
   * @param input the binary stream to read from
   * @return the immutable CSR graph
   * @throws IOException if the stream is truncated or malformed
   */
  static RailGraph load(InputStream input) throws IOException {
    var reader = new VarintReader(input);
    long rawNodeCount = reader.readUnsigned();
    if (rawNodeCount < 0 || rawNodeCount > Integer.MAX_VALUE - 1) {
      throw new IOException("Invalid node count: " + rawNodeCount);
    }
    int nodeCount = (int) rawNodeCount;

    double[] lon = new double[nodeCount];
    double[] lat = new double[nodeCount];
    long lastLon = 0L;
    long lastLat = 0L;
    for (int i = 0; i < nodeCount; i++) {
      lastLon += decodeZigZag(reader.readUnsigned());
      lastLat += decodeZigZag(reader.readUnsigned());
      lon[i] = lastLon / 1e7;
      lat[i] = lastLat / 1e7;
    }

    int[] edgeStart = new int[nodeCount + 1];
    int capacity = Math.max(16, nodeCount * 3);
    int[] edgeTarget = new int[capacity];
    byte[] edgeKind = new byte[capacity];
    double[] edgeWeight = new double[capacity];
    int edgeIndex = 0;

    for (int node = 0; node < nodeCount; node++) {
      edgeStart[node] = edgeIndex;
      long rawDegree = reader.readUnsigned();
      if (rawDegree < 0 || rawDegree > Integer.MAX_VALUE - edgeIndex) {
        throw new IOException("Invalid edge count: " + rawDegree);
      }
      int degree = (int) rawDegree;
      int needed = edgeIndex + degree;
      if (needed > capacity) {
        while (capacity < needed) {
          capacity = Math.max(needed, capacity * 2);
        }
        edgeTarget = Arrays.copyOf(edgeTarget, capacity);
        edgeKind = Arrays.copyOf(edgeKind, capacity);
        edgeWeight = Arrays.copyOf(edgeWeight, capacity);
      }
      for (int j = 0; j < degree; j++) {
        long packed = reader.readUnsigned();
        byte kind = (byte) (packed & 3L);
        long targetLong = node + decodeZigZag(packed >>> 2);
        if (targetLong < 0 || targetLong >= nodeCount) {
          throw new IOException("Edge target out of bounds: " + targetLong);
        }
        int target = (int) targetLong;
        double weight =
            kind == KIND_STATION
                ? reader.readUnsigned() / 100.0
                : haversineMeters(lon[node], lat[node], lon[target], lat[target]);
        edgeTarget[edgeIndex] = target;
        edgeKind[edgeIndex] = kind;
        edgeWeight[edgeIndex] = weight;
        edgeIndex++;
      }
    }
    edgeStart[nodeCount] = edgeIndex;

    if (edgeIndex != capacity) {
      edgeTarget = Arrays.copyOf(edgeTarget, edgeIndex);
      edgeKind = Arrays.copyOf(edgeKind, edgeIndex);
      edgeWeight = Arrays.copyOf(edgeWeight, edgeIndex);
    }
    return new RailGraph(lon, lat, edgeStart, edgeTarget, edgeKind, edgeWeight);
  }

  /**
   * Decodes an unsigned ZigZag-encoded 64-bit integer back to a signed 64-bit integer.
   *
   * @param encoded the unsigned ZigZag value
   * @return the decoded signed delta
   */
  static long decodeZigZag(long encoded) {
    return (encoded >>> 1) ^ -(encoded & 1L);
  }

  /**
   * Computes the great-circle distance in metres between two WGS84 points.
   *
   * @param lonA departure longitude in degrees
   * @param latA departure latitude in degrees
   * @param lonB arrival longitude in degrees
   * @param latB arrival latitude in degrees
   * @return the distance in metres
   */
  static double haversineMeters(double lonA, double latA, double lonB, double latB) {
    double dLat = toRadians(latB - latA);
    double dLon = toRadians(lonB - lonA);
    double sinLat = Math.sin(dLat / 2.0);
    double sinLon = Math.sin(dLon / 2.0);
    double s =
        sinLat * sinLat + Math.cos(toRadians(latA)) * Math.cos(toRadians(latB)) * (sinLon * sinLon);
    return 2.0 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(s));
  }

  /**
   * Computes the length of the hypotenuse the way the prototype's JavaScript engine does: the
   * larger side scales both, and the squares are summed with Kahan compensation. The routing
   * thresholds are compared with this value, so it must match to the last bit.
   *
   * @param x the first side
   * @param y the second side
   * @return the length of the hypotenuse
   */
  static double hypot(double x, double y) {
    double ax = Math.abs(x);
    double ay = Math.abs(y);
    double max = Math.max(ax, ay);
    if (Double.isNaN(x) || Double.isNaN(y)) {
      return Double.isInfinite(x) || Double.isInfinite(y) ? Double.POSITIVE_INFINITY : Double.NaN;
    }
    if (Double.isInfinite(max)) {
      return Double.POSITIVE_INFINITY;
    }
    if (max == 0.0) {
      return 0.0;
    }
    double sum = 0.0;
    double compensation = 0.0;
    for (double side : new double[] {ax, ay}) {
      double n = side / max;
      double summand = n * n - compensation;
      double preliminary = sum + summand;
      compensation = (preliminary - sum) - summand;
      sum = preliminary;
    }
    return Math.sqrt(sum) * max;
  }

  /**
   * Simplifies a polyline with the Douglas-Peucker algorithm using a metric planar projection
   * anchored at the first vertex.
   *
   * @param points the input vertices
   * @param toleranceMeters the perpendicular tolerance in metres
   * @return an immutable simplified list preserving the endpoints
   */
  static List<Coord> simplify(List<Coord> points, double toleranceMeters) {
    int size = points.size();
    if (size <= 2) {
      return List.copyOf(points);
    }
    double lat0 = points.getFirst().lat();
    double kx = METERS_PER_DEGREE_LON_AT_EQUATOR * Math.cos(toRadians(lat0));
    double ky = METERS_PER_DEGREE_LAT;
    double[] px = new double[size];
    double[] py = new double[size];
    for (int i = 0; i < size; i++) {
      Coord c = points.get(i);
      px[i] = c.lon() * kx;
      py[i] = c.lat() * ky;
    }
    double sqTol = toleranceMeters * toleranceMeters;
    List<Coord> out = new ArrayList<>();
    out.add(points.getFirst());
    simplifyStep(points, px, py, 0, size - 1, sqTol, out);
    out.add(points.getLast());
    return List.copyOf(out);
  }

  /**
   * Rounds a coordinate in degrees to five decimal places using half-away-from-zero semantics.
   *
   * @param value the coordinate in degrees
   * @return the rounded coordinate
   */
  static double round5(double value) {
    double rounded = new BigDecimal(value).setScale(5, RoundingMode.HALF_UP).doubleValue();
    return rounded == 0.0 ? 0.0 : rounded;
  }

  /**
   * Opens a required classpath resource stream.
   *
   * @param resourcePath path relative to the classpath root
   * @return the opened stream
   */
  static InputStream openResource(String resourcePath) {
    ClassLoader contextLoader = Thread.currentThread().getContextClassLoader();
    InputStream stream =
        contextLoader != null ? contextLoader.getResourceAsStream(resourcePath) : null;
    if (stream == null) {
      stream = RailGraph.class.getResourceAsStream("/" + resourcePath);
    }
    if (stream == null) {
      throw new UncheckedIOException(
          new IOException("Missing classpath resource: " + resourcePath));
    }
    return stream;
  }

  private static double toRadians(double degrees) {
    return (degrees * Math.PI) / 180.0;
  }

  private static void simplifyStep(
      List<Coord> points,
      double[] px,
      double[] py,
      int first,
      int last,
      double sqTol,
      List<Coord> out) {
    double maxSq = sqTol;
    int index = -1;
    for (int i = first + 1; i < last; i++) {
      double sq = sqSegDist(px[i], py[i], px[first], py[first], px[last], py[last]);
      if (sq > maxSq) {
        index = i;
        maxSq = sq;
      }
    }
    if (index > 0) {
      simplifyStep(points, px, py, first, index, sqTol, out);
      out.add(points.get(index));
      simplifyStep(points, px, py, index, last, sqTol, out);
    }
  }

  private static double sqSegDist(
      double px, double py, double ax, double ay, double bx, double by) {
    double x = ax;
    double y = ay;
    double dx = bx - x;
    double dy = by - y;
    if (dx != 0.0 || dy != 0.0) {
      double t = ((px - x) * dx + (py - y) * dy) / (dx * dx + dy * dy);
      if (t > 1.0) {
        x = bx;
        y = by;
      } else if (t > 0.0) {
        x += dx * t;
        y += dy * t;
      }
    }
    dx = px - x;
    dy = py - y;
    return dx * dx + dy * dy;
  }

  /** A longitude and latitude pair in degrees. */
  record Coord(double lon, double lat) {}

  /** Buffered reader of unsigned 64-bit LEB128 varints over an {@link InputStream}. */
  static final class VarintReader {

    private final InputStream input;
    private final byte[] buffer = new byte[8192];
    private int pos;
    private int limit;

    VarintReader(InputStream input) {
      this.input = input;
    }

    /**
     * Reads the next unsigned LEB128 varint (up to 64 bits).
     *
     * @return the raw 64-bit unsigned value
     * @throws IOException if the stream ends prematurely or the varint exceeds 64 bits
     */
    long readUnsigned() throws IOException {
      long value = 0L;
      int shift = 0;
      while (true) {
        int b = readByte();
        if (shift == 63 && (b & 0xFE) != 0) {
          throw new IOException("Varint exceeds 64 bits");
        }
        value |= (long) (b & 0x7F) << shift;
        if ((b & 0x80) == 0) {
          return value;
        }
        shift += 7;
      }
    }

    private int readByte() throws IOException {
      if (pos >= limit) {
        do {
          limit = input.read(buffer, 0, buffer.length);
        } while (limit == 0);
        pos = 0;
        if (limit < 0) {
          throw new EOFException("Unexpected end of varint stream");
        }
      }
      return buffer[pos++] & 0xFF;
    }
  }
}
