package fr.schwager.apps.railhunter;

import fr.schwager.module.ApplicationModule;
import jakarta.enterprise.context.ApplicationScoped;

/**
 * Declares the RailHunter application module to the hub.
 *
 * <p>The module is discovered through CDI: this {@code @ApplicationScoped} bean lives in a
 * Jandex-indexed jar, so the hub registry finds it without any manual registration. Only the
 * identity of the module is customized here; every other aspect keeps the SPI defaults, in
 * particular the API prefix {@code /api/apps/railhunter} derived from {@link #code()}.
 */
@ApplicationScoped
public class RailhunterModule implements ApplicationModule {

  /**
   * Returns the stable functional identifier of this module.
   *
   * @return {@code "railhunter"}
   */
  @Override
  public String code() {
    return "railhunter";
  }

  /**
   * Returns the frontend route of this module's dashboard tile.
   *
   * @return {@code "/apps/railhunter"}
   */
  @Override
  public String routePath() {
    return "/apps/railhunter";
  }

  /**
   * Returns the icon rendered on this module's dashboard tile.
   *
   * @return {@code "train"}
   */
  @Override
  public String icon() {
    return "train";
  }
}
