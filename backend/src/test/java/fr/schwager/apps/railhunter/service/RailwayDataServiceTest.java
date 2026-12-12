package fr.schwager.apps.railhunter.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;

import fr.schwager.apps.railhunter.service.RailwayDataService.DataAsset;
import java.io.IOException;
import java.io.InputStream;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** Loading of the packaged railway reference datasets into memory. */
class RailwayDataServiceTest {

  private RailwayDataService dataService;

  @BeforeEach
  void setUp() {
    dataService = new RailwayDataService();
  }

  @Test
  @DisplayName("loads every reference dataset into memory")
  void loads_every_reference_dataset_into_memory() {
    assertThat(dataService.nationalStations().size()).isPositive();
    assertThat(dataService.idfStations().size()).isPositive();
    assertThat(dataService.nationalTracks().size()).isPositive();
    assertThat(dataService.idfTracks().size()).isPositive();
    assertThat(dataService.idfLines().size()).isPositive();
    assertThat(dataService.regions().size()).isPositive();
  }

  @Test
  @DisplayName("computes the etag as the SHA-256 hex of the dataset content")
  void etags_are_the_sha256_hex_of_the_content() throws NoSuchAlgorithmException {
    assertEtag(dataService.nationalStations(), "railhunter/data/national-stations.json");
    assertEtag(dataService.idfStations(), "railhunter/data/idf-stations.json");
    assertEtag(dataService.nationalTracks(), "railhunter/data/national-network.geojson");
    assertEtag(dataService.idfTracks(), "railhunter/data/idf-network.geojson");
    assertEtag(dataService.idfLines(), "railhunter/data/idf-lines.json");
    assertEtag(dataService.regions(), "railhunter/data/regions.json");
  }

  @Test
  @DisplayName("opens fresh streams over the same content on every call")
  void open_streams_return_fresh_streams_over_the_same_content() throws IOException {
    var asset = dataService.idfLines();

    byte[] first;
    byte[] second;
    try (InputStream stream = asset.openStream()) {
      first = stream.readAllBytes();
    }
    try (InputStream stream = asset.openStream()) {
      second = stream.readAllBytes();
    }

    assertThat(first).isEqualTo(second).isNotEmpty();
  }

  @Test
  @DisplayName("reports a missing resource instead of serving nothing")
  void a_missing_resource_is_reported() {
    assertThatExceptionOfType(IllegalStateException.class)
        .isThrownBy(() -> RailwayDataService.loadResource("railhunter/data/does-not-exist.json"))
        .withMessageContaining("does-not-exist.json");
  }

  private static void assertEtag(DataAsset asset, String resourcePath)
      throws NoSuchAlgorithmException {
    byte[] content;
    try (InputStream stream =
        RailwayDataServiceTest.class.getResourceAsStream("/" + resourcePath)) {
      assertThat(stream).isNotNull();
      content = stream.readAllBytes();
    } catch (IOException e) {
      throw new IllegalStateException("Failed to read the test resource " + resourcePath, e);
    }
    assertThat(asset.etag()).isEqualTo(sha256Hex(content));
  }

  private static String sha256Hex(byte[] content) throws NoSuchAlgorithmException {
    var digest = MessageDigest.getInstance("SHA-256").digest(content);
    return HexFormat.of().formatHex(digest);
  }
}
