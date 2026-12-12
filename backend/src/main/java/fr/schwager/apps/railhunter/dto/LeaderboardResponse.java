package fr.schwager.apps.railhunter.dto;

import fr.schwager.apps.railhunter.entity.Network;
import java.util.List;
import org.jspecify.annotations.Nullable;

/**
 * Payload of the leaderboard endpoint.
 *
 * @param network the network the ranking is computed on
 * @param entries the ten best travellers, ranked from 1
 * @param currentUserRank the rank of the caller over every traveller, or {@code null} when the
 *     caller has no journey on the network
 * @param travellers the number of travellers with at least one journey on the network
 */
public record LeaderboardResponse(
    Network network,
    List<LeaderboardEntry> entries,
    @Nullable Integer currentUserRank,
    int travellers) {}
