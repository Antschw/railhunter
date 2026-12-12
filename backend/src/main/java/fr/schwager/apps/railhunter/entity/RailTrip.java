package fr.schwager.apps.railhunter.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.UpdateTimestamp;
import org.hibernate.annotations.UuidGenerator;
import org.hibernate.type.SqlTypes;
import org.jspecify.annotations.Nullable;

/**
 * One journey recorded by an account.
 *
 * @implNote Station names, distance and path are stored with the journey: a later change of the
 *     railway data must not alter what was recorded.
 */
@Entity
@Table(name = "railhunter_trips")
public class RailTrip {

  @Id @UuidGenerator public UUID id;

  /** Owner, as identified by the hub. */
  @Column(name = "user_id", nullable = false, updatable = false)
  public UUID userId;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 10)
  public Network network;

  @Column(name = "from_id", nullable = false, length = 80)
  public String fromId;

  @Column(name = "from_name", nullable = false, length = 200)
  public String fromName;

  @Column(name = "to_id", nullable = false, length = 80)
  public String toId;

  @Column(name = "to_name", nullable = false, length = 200)
  public String toName;

  /** Day of the journey; {@code null} when the traveller does not remember it. */
  @Column(name = "trip_date")
  public @Nullable LocalDate date;

  @Enumerated(EnumType.STRING)
  @Column(name = "train_type", nullable = false, length = 20)
  public TrainType trainType;

  /**
   * Line of an Ile-de-France journey, such as {@code RER A}; always {@code null} on the national
   * one.
   */
  @Column(name = "line_code", length = 20)
  public @Nullable String lineCode;

  @Column(name = "distance_km", nullable = false)
  public double distanceKm;

  /** Longitude and latitude pairs, from departure to arrival. */
  @JdbcTypeCode(SqlTypes.JSON)
  @Column(nullable = false, columnDefinition = "jsonb")
  public List<List<Double>> path;

  @CreationTimestamp
  @Column(name = "created_at", nullable = false, updatable = false)
  public Instant createdAt;

  @UpdateTimestamp
  @Column(name = "updated_at", nullable = false)
  public Instant updatedAt;
}
