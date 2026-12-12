package fr.schwager.apps.railhunter.routing;

import fr.schwager.apps.railhunter.entity.Network;
import fr.schwager.apps.railhunter.entity.TrainType;
import java.util.List;
import org.jspecify.annotations.Nullable;

/** Finds the tracks a direct train follows between two stations. */
public interface RoutePlanner {

  /**
   * Plans a direct journey.
   *
   * @param request the stations and the train
   * @return the stations as the network names them, the path and its length
   * @throws fr.schwager.apps.railhunter.exception.RailhunterException no direct train of that kind
   *     links the two stations, or one of them is unknown
   * @implSpec The result only depends on the request: same request, same route.
   */
  PlannedRoute plan(RouteRequest request);

  /**
   * A journey to plan.
   *
   * @param network the network to travel on
   * @param fromId the departure station
   * @param toId the arrival station
   * @param trainType the kind of train
   * @param lineCode the Ile-de-France line, or {@code null} to take the first one serving both
   *     stations; ignored on the national network
   */
  record RouteRequest(
      Network network,
      String fromId,
      String toId,
      TrainType trainType,
      @Nullable String lineCode) {}

  /**
   * A planned journey.
   *
   * @param fromName name of the departure station
   * @param toName name of the arrival station
   * @param lineCode the Ile-de-France line followed, {@code null} on the national network
   * @param distanceKm length of the path, rounded to a tenth of a kilometre
   * @param path longitude and latitude pairs, from departure to arrival
   */
  record PlannedRoute(
      String fromName,
      String toName,
      @Nullable String lineCode,
      double distanceKm,
      List<List<Double>> path) {}
}
