package fr.schwager.apps.railhunter.repository;

import fr.schwager.apps.railhunter.entity.Network;
import fr.schwager.apps.railhunter.entity.RailTrip;
import io.quarkus.hibernate.orm.panache.PanacheRepositoryBase;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * Journeys, always read through their owner.
 *
 * @apiNote Except for {@link #listByNetwork(Network)}, which only feeds aggregates, every method
 *     takes the owner: a journey of another account is simply not found.
 */
@ApplicationScoped
public class RailTripRepository implements PanacheRepositoryBase<RailTrip, UUID> {

  private static final String RECENT_FIRST = " order by date desc nulls last, createdAt desc";

  /**
   * Lists the journeys of an account, the most recent first and the undated ones last.
   *
   * @param userId the owner
   * @param network the only network to keep, or {@code null} for both
   * @return the journeys
   */
  public List<RailTrip> listOwned(UUID userId, @Nullable Network network) {
    return network == null
        ? list("userId = ?1" + RECENT_FIRST, userId)
        : list("userId = ?1 and network = ?2" + RECENT_FIRST, userId, network);
  }

  /**
   * Finds one journey of an account.
   *
   * @param id the journey
   * @param userId the owner
   * @return the journey, or empty when it does not exist or belongs to someone else
   */
  public Optional<RailTrip> findOwned(UUID id, UUID userId) {
    return find("id = ?1 and userId = ?2", id, userId).firstResultOptional();
  }

  /**
   * Lists the journeys of every account on one network.
   *
   * @param network the network
   * @return the journeys, in no particular order
   * @apiNote For aggregates only: nothing read here may reach another account as is.
   */
  public List<RailTrip> listByNetwork(Network network) {
    return list("network", network);
  }
}
