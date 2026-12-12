package fr.schwager.apps.railhunter.routing;

import com.fasterxml.jackson.databind.ObjectMapper;
import fr.schwager.apps.railhunter.exception.RailhunterException;
import fr.schwager.apps.railhunter.exception.RailhunterException.Reason;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.util.function.Supplier;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Plans journeys on both networks from the railway data shipped in the jar.
 *
 * <p>The data of each network is loaded the first time a journey needs it, once, whatever the
 * number of concurrent requests; it is immutable afterwards.
 */
@ApplicationScoped
public class DefaultRoutePlanner implements RoutePlanner {

  private static final Logger LOG = LoggerFactory.getLogger(DefaultRoutePlanner.class);

  private final Lazy<NationalRouter> national;
  private final Lazy<IdfRouter> idf;

  /**
   * Creates the planner.
   *
   * @param mapper the JSON reader of the railway data
   */
  @Inject
  public DefaultRoutePlanner(ObjectMapper mapper) {
    this(() -> loadNational(mapper), () -> IdfRouter.load(mapper));
  }

  DefaultRoutePlanner(Supplier<NationalRouter> national, Supplier<IdfRouter> idf) {
    this.national = new Lazy<>(national);
    this.idf = new Lazy<>(idf);
  }

  @Override
  public PlannedRoute plan(RouteRequest request) {
    if (request.trainType().network() != request.network()) {
      throw new RailhunterException(Reason.TRAIN_TYPE_MISMATCH);
    }
    return switch (request.network()) {
      case NATIONAL -> national.get().route(request.fromId(), request.toId(), request.trainType());
      case IDF ->
          idf.get()
              .route(request.fromId(), request.toId(), request.lineCode(), request.trainType());
    };
  }

  private static NationalRouter loadNational(ObjectMapper mapper) {
    long start = System.nanoTime();
    NationalRouter router = NationalRouter.load(mapper);
    LOG.info(
        "Loaded the national railway graph: {} nodes in {} ms",
        router.nodeCount(),
        (System.nanoTime() - start) / 1_000_000);
    return router;
  }

  /** A value computed on first use, by one thread only. */
  private static final class Lazy<T> {

    private final Supplier<T> loader;
    private volatile @Nullable T value;

    Lazy(Supplier<T> loader) {
      this.loader = loader;
    }

    T get() {
      T current = value;
      if (current == null) {
        synchronized (this) {
          current = value;
          if (current == null) {
            current = loader.get();
            value = current;
          }
        }
      }
      return current;
    }
  }
}
