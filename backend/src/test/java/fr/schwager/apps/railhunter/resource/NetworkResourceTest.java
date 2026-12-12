package fr.schwager.apps.railhunter.resource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import fr.schwager.apps.railhunter.service.RailwayDataService;
import fr.schwager.apps.railhunter.service.RailwayDataService.DataAsset;
import jakarta.ws.rs.core.EntityTag;
import jakarta.ws.rs.core.HttpHeaders;
import jakarta.ws.rs.core.Request;
import jakarta.ws.rs.core.Response;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** Caching behaviour of the reference data endpoints: strong ETag and 304 handling. */
class NetworkResourceTest {

  private static final String CACHE_CONTROL = "private, max-age=86400";

  private RailwayDataService dataService;
  private Request request;
  private NetworkResource resource;

  @BeforeEach
  void setUp() {
    dataService = mock(RailwayDataService.class);
    request = mock(Request.class);
    resource = new NetworkResource(dataService);
  }

  @Test
  @DisplayName("each route serves its own dataset with an ETag and a private cache header")
  void each_route_serves_its_own_dataset() throws IOException {
    var nationalStations = asset("a".repeat(64), "national-stations");
    var idfStations = asset("b".repeat(64), "idf-stations");
    var nationalTracks = asset("c".repeat(64), "national-tracks");
    var idfTracks = asset("d".repeat(64), "idf-tracks");
    var idfLines = asset("e".repeat(64), "idf-lines");
    var regions = asset("g".repeat(64), "regions");
    when(dataService.nationalStations()).thenReturn(nationalStations);
    when(dataService.idfStations()).thenReturn(idfStations);
    when(dataService.nationalTracks()).thenReturn(nationalTracks);
    when(dataService.idfTracks()).thenReturn(idfTracks);
    when(dataService.idfLines()).thenReturn(idfLines);
    when(dataService.regions()).thenReturn(regions);

    assertServed(resource.nationalStations(request), nationalStations, "national-stations");
    assertServed(resource.idfStations(request), idfStations, "idf-stations");
    assertServed(resource.nationalTracks(request), nationalTracks, "national-tracks");
    assertServed(resource.idfTracks(request), idfTracks, "idf-tracks");
    assertServed(resource.idfLines(request), idfLines, "idf-lines");
    assertServed(resource.regions(request), regions, "regions");
  }

  @Test
  @DisplayName("the regions route answers 304 with the same ETag when the client tag matches")
  void regions_route_answers_304_when_the_client_tag_matches() {
    var regions = asset("g".repeat(64), "regions");
    when(dataService.regions()).thenReturn(regions);
    when(request.evaluatePreconditions(any(EntityTag.class)))
        .thenReturn(Response.status(Response.Status.NOT_MODIFIED));

    var response = resource.regions(request);

    assertThat(response.getStatus()).isEqualTo(304);
    assertThat(response.getEntity()).isNull();
    assertThat(response.getHeaderString(HttpHeaders.ETAG)).isEqualTo("\"" + "g".repeat(64) + "\"");
    assertThat(response.getHeaderString(HttpHeaders.CACHE_CONTROL)).isEqualTo(CACHE_CONTROL);
  }

  @Test
  @DisplayName("answers 304 with the same ETag when the client tag matches")
  void answers_304_when_the_client_tag_matches() {
    var idfLines = asset("e".repeat(64), "idf-lines");
    when(dataService.idfLines()).thenReturn(idfLines);
    when(request.evaluatePreconditions(any(EntityTag.class)))
        .thenReturn(Response.status(Response.Status.NOT_MODIFIED));

    var response = resource.idfLines(request);

    assertThat(response.getStatus()).isEqualTo(304);
    assertThat(response.getEntity()).isNull();
    assertThat(response.getHeaderString(HttpHeaders.ETAG)).isEqualTo("\"" + "e".repeat(64) + "\"");
    assertThat(response.getHeaderString(HttpHeaders.CACHE_CONTROL)).isEqualTo(CACHE_CONTROL);
  }

  @Test
  @DisplayName("serves the body when the request carries no matching precondition")
  void serves_the_body_when_the_request_has_no_matching_precondition() throws IOException {
    var asset = asset("f".repeat(64), "national-stations");
    when(dataService.nationalStations()).thenReturn(asset);
    when(request.evaluatePreconditions(any(EntityTag.class))).thenReturn(null);

    var response = resource.nationalStations(request);

    assertThat(response.getStatus()).isEqualTo(200);
    assertThat(response.getHeaderString(HttpHeaders.ETAG)).isEqualTo("\"" + "f".repeat(64) + "\"");
    assertThat(readBody(response)).isEqualTo("national-stations".getBytes(StandardCharsets.UTF_8));
  }

  private static DataAsset asset(String etag, String content) {
    var asset = mock(DataAsset.class);
    when(asset.etag()).thenReturn(etag);
    when(asset.openStream())
        .thenReturn(new ByteArrayInputStream(content.getBytes(StandardCharsets.UTF_8)));
    return asset;
  }

  private static void assertServed(Response response, DataAsset asset, String expectedContent)
      throws IOException {
    assertThat(response.getStatus()).isEqualTo(200);
    assertThat(response.getHeaderString(HttpHeaders.ETAG)).isEqualTo("\"" + asset.etag() + "\"");
    assertThat(response.getHeaderString(HttpHeaders.CACHE_CONTROL)).isEqualTo(CACHE_CONTROL);
    assertThat(readBody(response)).isEqualTo(expectedContent.getBytes(StandardCharsets.UTF_8));
  }

  private static byte[] readBody(Response response) throws IOException {
    return ((InputStream) response.getEntity()).readAllBytes();
  }
}
