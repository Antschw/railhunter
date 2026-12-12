package fr.schwager.apps.railhunter.dto;

import fr.schwager.apps.railhunter.entity.Network;
import fr.schwager.apps.railhunter.entity.TrainType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import org.jspecify.annotations.Nullable;

/**
 * Payload used to record or replace a journey.
 *
 * @param network the railway network of the journey
 * @param fromId the identifier of the departure station
 * @param toId the identifier of the arrival station
 * @param trainType the kind of train taken
 * @param lineCode the Ile-de-France line code, or {@code null} to pick the first common line
 * @param date the day of travel, or {@code null} when unknown
 */
public record TripRequest(
    @NotNull Network network,
    @NotBlank @Size(max = 80) String fromId,
    @NotBlank @Size(max = 80) String toId,
    @NotNull TrainType trainType,
    @Nullable @Size(max = 20) String lineCode,
    @Nullable @PastOrPresent LocalDate date) {}
