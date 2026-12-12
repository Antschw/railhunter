package fr.schwager.apps.railhunter.dto;

import fr.schwager.apps.railhunter.entity.Network;
import fr.schwager.apps.railhunter.entity.RailTrip;
import fr.schwager.apps.railhunter.entity.TrainType;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * Representation of a recorded journey returned by the API.
 *
 * @param id the journey identifier
 * @param network the railway network of the journey
 * @param fromId the departure station identifier
 * @param fromName the display name of the departure station
 * @param toId the arrival station identifier
 * @param toName the display name of the arrival station
 * @param date the day of travel, or {@code null} when unknown
 * @param trainType the kind of train taken
 * @param lineCode the Ile-de-France line followed, or {@code null} on the national network
 * @param distanceKm the computed route length in kilometres
 * @param path longitude and latitude pairs from departure to arrival
 * @param createdAt the instant when the journey was first recorded
 */
public record TripResponse(
    UUID id,
    Network network,
    String fromId,
    String fromName,
    String toId,
    String toName,
    @Nullable LocalDate date,
    TrainType trainType,
    @Nullable String lineCode,
    double distanceKm,
    List<List<Double>> path,
    Instant createdAt) {

  /**
   * Maps a persistent journey entity to its API representation.
   *
   * @param trip the journey entity
   * @return the corresponding response record
   */
  public static TripResponse of(RailTrip trip) {
    return new TripResponse(
        trip.id,
        trip.network,
        trip.fromId,
        trip.fromName,
        trip.toId,
        trip.toName,
        trip.date,
        trip.trainType,
        trip.lineCode,
        trip.distanceKm,
        trip.path.stream().map(List::copyOf).toList(),
        trip.createdAt);
  }
}
