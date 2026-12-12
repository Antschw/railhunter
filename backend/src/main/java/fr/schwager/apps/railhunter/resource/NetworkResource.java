package fr.schwager.apps.railhunter.resource;

import fr.schwager.apps.railhunter.service.RailwayDataService;
import fr.schwager.apps.railhunter.service.RailwayDataService.DataAsset;
import jakarta.annotation.security.RolesAllowed;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.EntityTag;
import jakarta.ws.rs.core.HttpHeaders;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Request;
import jakarta.ws.rs.core.Response;

/**
 * REST endpoints streaming the static railway reference datasets with private caching and strong
 * SHA-256 entity tags.
 */
@Path("/api/apps/railhunter/network")
@RolesAllowed("USER")
@Produces(MediaType.APPLICATION_JSON)
public class NetworkResource {

  private static final String CACHE_CONTROL = "private, max-age=86400";

  private final RailwayDataService railwayDataService;

  /**
   * Creates the resource.
   *
   * @param railwayDataService the in-memory railway reference data service
   */
  public NetworkResource(RailwayDataService railwayDataService) {
    this.railwayDataService = railwayDataService;
  }

  /**
   * Streams the national stations dataset, or answers {@code 304 Not Modified} when the client tag
   * matches.
   *
   * @param request the current HTTP request preconditions evaluator
   * @return the cached dataset response or {@code 304 Not Modified}
   */
  @GET
  @Path("/national/stations")
  public Response nationalStations(@Context Request request) {
    return serve(railwayDataService.nationalStations(), request);
  }

  /**
   * Streams the Ile-de-France stations dataset, or answers {@code 304 Not Modified} when the client
   * tag matches.
   *
   * @param request the current HTTP request preconditions evaluator
   * @return the cached dataset response or {@code 304 Not Modified}
   */
  @GET
  @Path("/idf/stations")
  public Response idfStations(@Context Request request) {
    return serve(railwayDataService.idfStations(), request);
  }

  /**
   * Streams the national tracks GeoJSON dataset, or answers {@code 304 Not Modified} when the
   * client tag matches.
   *
   * @param request the current HTTP request preconditions evaluator
   * @return the cached dataset response or {@code 304 Not Modified}
   */
  @GET
  @Path("/national/tracks")
  public Response nationalTracks(@Context Request request) {
    return serve(railwayDataService.nationalTracks(), request);
  }

  /**
   * Streams the Ile-de-France tracks GeoJSON dataset, or answers {@code 304 Not Modified} when the
   * client tag matches.
   *
   * @param request the current HTTP request preconditions evaluator
   * @return the cached dataset response or {@code 304 Not Modified}
   */
  @GET
  @Path("/idf/tracks")
  public Response idfTracks(@Context Request request) {
    return serve(railwayDataService.idfTracks(), request);
  }

  /**
   * Streams the Ile-de-France lines dataset, or answers {@code 304 Not Modified} when the client
   * tag matches.
   *
   * @param request the current HTTP request preconditions evaluator
   * @return the cached dataset response or {@code 304 Not Modified}
   */
  @GET
  @Path("/idf/lines")
  public Response idfLines(@Context Request request) {
    return serve(railwayDataService.idfLines(), request);
  }

  /**
   * Streams the regions grid dataset, or answers {@code 304 Not Modified} when the client tag
   * matches.
   *
   * @param request the current HTTP request preconditions evaluator
   * @return the cached dataset response or {@code 304 Not Modified}
   */
  @GET
  @Path("/regions")
  public Response regions(@Context Request request) {
    return serve(railwayDataService.regions(), request);
  }

  private static Response serve(DataAsset asset, Request request) {
    var etag = new EntityTag(asset.etag());
    var preconditions = request.evaluatePreconditions(etag);
    if (preconditions != null) {
      return preconditions.tag(etag).header(HttpHeaders.CACHE_CONTROL, CACHE_CONTROL).build();
    }
    return Response.ok(asset.openStream())
        .tag(etag)
        .header(HttpHeaders.CACHE_CONTROL, CACHE_CONTROL)
        .build();
  }
}
