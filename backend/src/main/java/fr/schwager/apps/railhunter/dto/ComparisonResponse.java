package fr.schwager.apps.railhunter.dto;

import fr.schwager.apps.railhunter.entity.Network;
import java.util.UUID;

/**
 * Payload of the comparison endpoint: kilometres and counts shared with another traveller.
 * Aggregates only, never a journey, a date, a station, a region name or a line name of the other
 * traveller.
 *
 * @param network the network the comparison is computed on
 * @param other the other traveller
 * @param commonKm kilometres of network covered by both
 * @param callerOnlyKm kilometres covered only by the caller
 * @param otherOnlyKm kilometres covered only by the other traveller
 * @param overlapPercent common kilometres over the smaller unique coverage, capped at 100
 * @param commonRegions number of regions visited by both
 * @param callerOnlyRegions number of regions visited only by the caller
 * @param otherOnlyRegions number of regions visited only by the other traveller
 * @param commonLines number of lines used by both
 * @param callerOnlyLines number of lines used only by the caller
 * @param otherOnlyLines number of lines used only by the other traveller
 */
public record ComparisonResponse(
    Network network,
    OtherTraveller other,
    double commonKm,
    double callerOnlyKm,
    double otherOnlyKm,
    double overlapPercent,
    int commonRegions,
    int callerOnlyRegions,
    int otherOnlyRegions,
    int commonLines,
    int callerOnlyLines,
    int otherOnlyLines) {

  /**
   * The other traveller of a comparison.
   *
   * @param userId the identifier
   * @param displayName the display name from the hub directory
   */
  public record OtherTraveller(UUID userId, String displayName) {}
}
