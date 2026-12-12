package fr.schwager.apps.railhunter.resource;

import fr.schwager.apps.railhunter.dto.PingResponse;
import fr.schwager.apps.railhunter.service.PingService;
import jakarta.annotation.security.RolesAllowed;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;

/**
 * Ping endpoint of the module, under the module's API prefix.
 *
 * <p>Every route of the module requires an authenticated hub user; the resource carries no business
 * logic and delegates to {@link PingService}.
 */
@Path("/api/apps/railhunter/ping")
@RolesAllowed("USER")
@Produces(MediaType.APPLICATION_JSON)
public class PingResource {

  private final PingService pingService;

  /**
   * Creates the resource.
   *
   * @param pingService the service producing the ping response
   */
  public PingResource(PingService pingService) {
    this.pingService = pingService;
  }

  /**
   * Answers a ping for the authenticated caller.
   *
   * @return the caller's identifier and this module's version
   */
  @GET
  public PingResponse ping() {
    return pingService.ping();
  }
}
