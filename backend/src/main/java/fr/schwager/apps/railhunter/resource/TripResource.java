package fr.schwager.apps.railhunter.resource;

import fr.schwager.apps.railhunter.dto.TripRequest;
import fr.schwager.apps.railhunter.dto.TripResponse;
import fr.schwager.apps.railhunter.entity.Network;
import fr.schwager.apps.railhunter.service.TripService;
import jakarta.annotation.security.RolesAllowed;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * REST endpoints for the authenticated caller's train journeys.
 *
 * <p>This resource only validates inputs and delegates every operation to {@link TripService}.
 */
@Path("/api/apps/railhunter/trips")
@RolesAllowed("USER")
@Consumes(MediaType.APPLICATION_JSON)
@Produces(MediaType.APPLICATION_JSON)
public class TripResource {

  private final TripService tripService;

  /**
   * Creates the resource.
   *
   * @param tripService the journey service
   */
  public TripResource(TripService tripService) {
    this.tripService = tripService;
  }

  /**
   * Lists the journeys of the authenticated caller, most recent first and undated ones last.
   *
   * @param network an optional network filter
   * @return the caller's journeys
   */
  @GET
  public List<TripResponse> list(@QueryParam("network") @Nullable Network network) {
    return tripService.list(network);
  }

  /**
   * Records a new journey for the authenticated caller.
   *
   * @param request the validated journey request
   * @return a {@code 201 Created} response carrying the recorded journey
   */
  @POST
  public Response create(@Valid @NotNull TripRequest request) {
    return Response.status(Response.Status.CREATED).entity(tripService.create(request)).build();
  }

  /**
   * Replaces an existing journey owned by the authenticated caller.
   *
   * @param id the journey identifier
   * @param request the validated journey request
   * @return the updated journey
   */
  @PUT
  @Path("/{id}")
  public TripResponse update(@PathParam("id") UUID id, @Valid @NotNull TripRequest request) {
    return tripService.update(id, request);
  }

  /**
   * Deletes a journey owned by the authenticated caller.
   *
   * @param id the journey identifier
   */
  @DELETE
  @Path("/{id}")
  public void delete(@PathParam("id") UUID id) {
    tripService.delete(id);
  }
}
