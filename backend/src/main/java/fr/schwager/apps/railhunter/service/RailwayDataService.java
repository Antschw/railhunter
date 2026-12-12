package fr.schwager.apps.railhunter.service;

import jakarta.enterprise.context.ApplicationScoped;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Loads the packaged railway reference datasets once into memory together with their SHA-256
 * digests.
 */
@ApplicationScoped
public class RailwayDataService {

  private static final Logger LOG = LoggerFactory.getLogger(RailwayDataService.class);

  static final String NATIONAL_STATIONS_PATH = "railhunter/data/national-stations.json";
  static final String IDF_STATIONS_PATH = "railhunter/data/idf-stations.json";
  static final String NATIONAL_TRACKS_PATH = "railhunter/data/national-network.geojson";
  static final String IDF_TRACKS_PATH = "railhunter/data/idf-network.geojson";
  static final String IDF_LINES_PATH = "railhunter/data/idf-lines.json";
  static final String REGIONS_PATH = "railhunter/data/regions.json";

  private final DataAsset nationalStations;
  private final DataAsset idfStations;
  private final DataAsset nationalTracks;
  private final DataAsset idfTracks;
  private final DataAsset idfLines;
  private final DataAsset regions;

  /** Loads all railway reference datasets from the classpath into memory. */
  public RailwayDataService() {
    this.nationalStations = loadResource(NATIONAL_STATIONS_PATH);
    this.idfStations = loadResource(IDF_STATIONS_PATH);
    this.nationalTracks = loadResource(NATIONAL_TRACKS_PATH);
    this.idfTracks = loadResource(IDF_TRACKS_PATH);
    this.idfLines = loadResource(IDF_LINES_PATH);
    this.regions = loadResource(REGIONS_PATH);
    LOG.debug("Loaded 6 railway reference datasets into memory");
  }

  /**
   * Returns the national stations dataset.
   *
   * @return the in-memory national stations asset
   */
  public DataAsset nationalStations() {
    return nationalStations;
  }

  /**
   * Returns the Ile-de-France stations dataset.
   *
   * @return the in-memory Ile-de-France stations asset
   */
  public DataAsset idfStations() {
    return idfStations;
  }

  /**
   * Returns the national tracks GeoJSON dataset.
   *
   * @return the in-memory national tracks asset
   */
  public DataAsset nationalTracks() {
    return nationalTracks;
  }

  /**
   * Returns the Ile-de-France tracks GeoJSON dataset.
   *
   * @return the in-memory Ile-de-France tracks asset
   */
  public DataAsset idfTracks() {
    return idfTracks;
  }

  /**
   * Returns the Ile-de-France lines dataset.
   *
   * @return the in-memory Ile-de-France lines asset
   */
  public DataAsset idfLines() {
    return idfLines;
  }

  /**
   * Returns the regions grid dataset.
   *
   * @return the in-memory regions asset
   */
  public DataAsset regions() {
    return regions;
  }

  static DataAsset loadResource(String resourcePath) {
    @Nullable ClassLoader classLoader = Thread.currentThread().getContextClassLoader();
    if (classLoader == null) {
      classLoader = RailwayDataService.class.getClassLoader();
    }
    try (@Nullable InputStream stream =
        classLoader != null
            ? classLoader.getResourceAsStream(resourcePath)
            : ClassLoader.getSystemResourceAsStream(resourcePath)) {
      if (stream == null) {
        throw new IllegalStateException("Missing railway data resource: " + resourcePath);
      }
      byte[] content = stream.readAllBytes();
      return new DataAsset(content, sha256Hex(content));
    } catch (IOException e) {
      throw new UncheckedIOException("Failed to read railway data resource: " + resourcePath, e);
    }
  }

  private static String sha256Hex(byte[] content) {
    try {
      byte[] digest = MessageDigest.getInstance("SHA-256").digest(content);
      return HexFormat.of().formatHex(digest);
    } catch (NoSuchAlgorithmException e) {
      throw new IllegalStateException("SHA-256 digest algorithm unavailable", e);
    }
  }

  /** An immutable railway dataset held in memory together with its strong SHA-256 ETag value. */
  public static final class DataAsset {

    private final byte[] content;
    private final String etag;

    private DataAsset(byte[] content, String etag) {
      this.content = content;
      this.etag = etag;
    }

    /**
     * Opens a new read-only stream over the in-memory bytes of this dataset.
     *
     * @return a fresh input stream positioned at the beginning of the dataset
     */
    public InputStream openStream() {
      return new ByteArrayInputStream(content);
    }

    /**
     * Returns the lowercase hexadecimal SHA-256 digest of this dataset's content.
     *
     * @return the 64-character hexadecimal SHA-256 digest
     */
    public String etag() {
      return etag;
    }

    /**
     * Returns the byte length of this dataset.
     *
     * @return the number of bytes
     */
    public int size() {
      return content.length;
    }
  }
}
