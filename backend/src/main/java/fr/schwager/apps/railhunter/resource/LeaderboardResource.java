package fr.schwager.apps.railhunter.resource;

import fr.schwager.apps.railhunter.dto.ComparisonResponse;
import fr.schwager.apps.railhunter.dto.LeaderboardResponse;
import fr.schwager.apps.railhunter.entity.Network;
import fr.schwager.apps.railhunter.service.LeaderboardService;
import jakarta.annotation.security.RolesAllowed;
import jakarta.ws.rs.DefaultValue;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import java.util.UUID;

/**
 * Leaderboard endpoints of the module, under the module's API prefix.
 *
 * <p>Every route requires an authenticated hub user; the resource carries no business logic and
 * delegates to {@link LeaderboardService}. Only aggregates are exposed, never a journey of another
 * traveller.
 */
@Path("/api/apps/railhunter/leaderboard")
@RolesAllowed("USER")
@Produces(MediaType.APPLICATION_JSON)
public class LeaderboardResource {

  private final LeaderboardService leaderboardService;

  /**
   * Creates the resource.
   *
   * @param leaderboardService the service producing the leaderboard and comparison responses
   */
  public LeaderboardResource(LeaderboardService leaderboardService) {
    this.leaderboardService = leaderboardService;
  }

  /**
   * Answers the ten best travellers of a network and the rank of the caller.
   *
   * @param network the network, {@code NATIONAL} by default
   * @return the leaderboard
   */
  @GET
  public LeaderboardResponse leaderboard(
      @QueryParam("network") @DefaultValue("NATIONAL") Network network) {
    return leaderboardService.leaderboard(network);
  }

  /**
   * Answers the kilometres and counts the caller shares with another traveller on a network.
   *
   * @param userId the other traveller
   * @param network the network, {@code NATIONAL} by default
   * @return the comparison
   */
  @GET
  @Path("/{userId}/comparison")
  public ComparisonResponse comparison(
      @PathParam("userId") UUID userId,
      @QueryParam("network") @DefaultValue("NATIONAL") Network network) {
    return leaderboardService.comparison(userId, network);
  }
}
