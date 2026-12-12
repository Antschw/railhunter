package fr.schwager.apps.railhunter.dto;

import fr.schwager.apps.railhunter.entity.TrainType;
import java.util.UUID;

/**
 * One row of the leaderboard: aggregates only, never a journey of the traveller.
 *
 * @param rank the rank, from 1
 * @param userId the traveller
 * @param displayName the display name from the hub directory
 * @param hasAvatar whether the traveller has an avatar
 * @param currentUser whether this row is the caller
 * @param totalKm the summed distance of the journeys on the network
 * @param uniqueKm the covered kilometres of the network, repeated tracks counted once
 * @param networkPercent the share of the whole network covered, capped at 100
 * @param trips the number of journeys on the network
 * @param regions the number of regions visited, always 0 on Ile-de-France
 * @param lines the number of distinct lines used, always 0 on the national network
 * @param topTrainType the most frequent kind of train, ties broken by declaration order
 */
public record LeaderboardEntry(
    int rank,
    UUID userId,
    String displayName,
    boolean hasAvatar,
    boolean currentUser,
    double totalKm,
    double uniqueKm,
    double networkPercent,
    int trips,
    int regions,
    int lines,
    TrainType topTrainType) {}
