package fr.schwager.apps.railhunter.exception;

import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.UriInfo;
import jakarta.ws.rs.ext.ExceptionMapper;
import jakarta.ws.rs.ext.Provider;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

/**
 * RFC 9457 body of a refused request, extended with its {@code reason}.
 *
 * @apiNote The title is a fixed English sentence: the client shows its own translation of {@code
 *     reason}, the only part that means something to the traveller.
 */
@Provider
public class RailhunterExceptionMapper implements ExceptionMapper<RailhunterException> {

  private static final String TYPE_PREFIX = "https://schwager.fr/problems/railhunter/";

  @Context UriInfo uriInfo;

  @Override
  public Response toResponse(RailhunterException exception) {
    var reason = exception.reason();
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("type", TYPE_PREFIX + reason.name().toLowerCase(Locale.ROOT).replace('_', '-'));
    body.put("title", reason.status() == 404 ? "Not found" : "Journey refused");
    body.put("status", reason.status());
    body.put("detail", reason.name());
    body.put("instance", uriInfo.getPath());
    body.put("reason", reason.name());
    return Response.status(reason.status()).type("application/problem+json").entity(body).build();
  }
}
