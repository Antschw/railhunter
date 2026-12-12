package fr.schwager.apps.railhunter.service;

import fr.schwager.apps.railhunter.dto.PingResponse;
import fr.schwager.module.identity.CallerIdentity;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Business logic behind the ping endpoint.
 *
 * <p>The resource layer only routes here; the caller's identity is read from the hub port, never
 * from the request, and the reported version is the {@code Implementation-Version} attribute of the
 * jar this class is loaded from.
 */
@ApplicationScoped
public class PingService {

  private static final Logger LOG = LoggerFactory.getLogger(PingService.class);
  private static final String DEV_VERSION = "dev";

  private final CallerIdentity callerIdentity;

  /**
   * Creates the service.
   *
   * @param callerIdentity the port giving the identity of the account making the current request
   */
  public PingService(CallerIdentity callerIdentity) {
    this.callerIdentity = callerIdentity;
  }

  /**
   * Builds the ping response for the current caller.
   *
   * @return the caller's identifier together with this module's version
   */
  public PingResponse ping() {
    var userId = callerIdentity.id();
    var response = new PingResponse(userId, version());
    LOG.debug("Served ping for user {}", userId);
    return response;
  }

  private static String version() {
    return Optional.ofNullable(PingService.class.getPackage().getImplementationVersion())
        .orElse(DEV_VERSION);
  }
}
