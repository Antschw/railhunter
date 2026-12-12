package fr.schwager.apps.railhunter.dto;

import java.util.UUID;

/**
 * Payload of the ping endpoint.
 *
 * @param userId the identifier of the authenticated caller, taken from the hub identity port
 * @param version the version of this module read from the jar manifest, or {@code "dev"} when the
 *     classes are not loaded from a packaged jar
 */
public record PingResponse(UUID userId, String version) {}
