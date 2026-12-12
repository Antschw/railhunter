package fr.schwager.apps.railhunter.coverage;

import fr.schwager.apps.railhunter.entity.RailTrip;
import java.text.Normalizer;
import java.util.EnumSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.jspecify.annotations.Nullable;

/**
 * Locates the French regions a journey visits.
 *
 * <p>A station is located by keywords matched against its accent-stripped lower-case name; when no
 * keyword matches, its coordinates fall back on approximate bounding boxes. International stations
 * count for no region. Pure functions, no CDI state.
 */
public final class RegionLocator {

  /** The thirteen regions of metropolitan France. */
  public enum RegionCode {
    ARA,
    BFC,
    BRE,
    CVL,
    GES,
    HDF,
    IDF,
    NOR,
    NAQ,
    OCC,
    PDL,
    PAC,
    COR
  }

  private static final List<String> INTERNATIONAL_KEYWORDS =
      List.of(
          "londres",
          "st-pancras",
          "saint-pancras",
          "bruxelles",
          "brussels",
          "bale",
          "basel",
          "geneve",
          "geneva",
          "cornavin",
          "turin",
          "torino",
          "milan",
          "milano",
          "barcelone",
          "barcelona",
          "lausanne",
          "zurich",
          "frankfurt",
          "stuttgart",
          "luxembourg",
          "suisse",
          "espagne",
          "belgique",
          "italie",
          "allemagne",
          "angleterre");

  private static final List<String> BRETAGNE =
      keywords(
          "rennes",
          "brest",
          "quimper",
          "saint-malo",
          "vannes",
          "lorient",
          "saint-brieuc",
          "guingamp",
          "paimpol");
  private static final List<String> GRAND_EST =
      keywords(
          "strasbourg", "metz", "nancy", "reims", "mulhouse", "colmar", "troyes", "charleville");
  private static final List<String> HAUTS_DE_FRANCE =
      keywords(
          "lille",
          "amiens",
          "calais",
          "dunkerque",
          "arras",
          "valenciennes",
          "beauvais",
          "saint-quentin");
  private static final List<String> ARA =
      keywords(
          "lyon",
          "grenoble",
          "saint-etienne",
          "clermont-ferrand",
          "annecy",
          "chambery",
          "valence",
          "bourg-en-bresse");
  private static final List<String> PAC =
      keywords(
          "marseille",
          "nice",
          "toulon",
          "aix-en-provence",
          "avignon",
          "cannes",
          "antibes",
          "arles");
  private static final List<String> NAQ =
      keywords(
          "bordeaux",
          "poitiers",
          "limoges",
          "la rochelle",
          "pau",
          "bayonne",
          "biarritz",
          "angouleme",
          "agen",
          "arcachon",
          "hendaye");
  private static final List<String> OCC =
      keywords(
          "toulouse",
          "montpellier",
          "nimes",
          "perpignan",
          "beziers",
          "narbonne",
          "carcassonne",
          "albi",
          "rodez",
          "cerbere",
          "tarbes",
          "lourdes");
  private static final List<String> PDL =
      keywords(
          "nantes",
          "angers",
          "le mans",
          "saint-nazaire",
          "la baule",
          "laval",
          "la roche-sur-yon",
          "les sables-d-olonne",
          "le croisic");
  private static final List<String> NORMANDIE =
      keywords(
          "rouen",
          "caen",
          "le havre",
          "cherbourg",
          "deauville",
          "trouville",
          "dieppe",
          "evreux",
          "lisieux");
  private static final List<String> CVL =
      keywords(
          "orleans",
          "tours",
          "bourges",
          "chartres",
          "blois",
          "chateauroux",
          "vierzon",
          "vendome",
          "saint-pierre-des-corps");
  private static final List<String> BFC =
      keywords(
          "dijon",
          "besancon",
          "belfort",
          "chalon-sur-saone",
          "nevers",
          "auxerre",
          "macon",
          "montbeliard",
          "dole");
  private static final List<String> IDF =
      keywords(
          "paris",
          "versailles",
          "saint-denis",
          "cergy",
          "massy",
          "marne-la-vallee",
          "roissy",
          "nanterre",
          "creteil",
          "boulogne",
          "montreuil",
          "argenteuil",
          "saint-germain-en-laye");

  private RegionLocator() {}

  /**
   * Returns the regions visited by a journey: the regions of both stations and of every point of
   * its path. International stations contribute nothing.
   *
   * @param trip the journey
   * @return the visited regions
   */
  public static Set<RegionCode> regionsOf(RailTrip trip) {
    Set<RegionCode> visited = EnumSet.noneOf(RegionCode.class);
    var path = trip.path;
    Double firstLon = null;
    Double firstLat = null;
    Double lastLon = null;
    Double lastLat = null;
    if (path != null && !path.isEmpty()) {
      var first = path.getFirst();
      var last = path.getLast();
      firstLon = first.get(0);
      firstLat = first.get(1);
      lastLon = last.get(0);
      lastLat = last.get(1);
    }
    addIfFrench(visited, regionOfStation(trip.fromId, trip.fromName, firstLon, firstLat));
    addIfFrench(visited, regionOfStation(trip.toId, trip.toName, lastLon, lastLat));
    if (path != null) {
      for (var pt : path) {
        visited.add(regionFromCoordinates(pt.get(0), pt.get(1)));
      }
    }
    return visited;
  }

  /**
   * Returns the region of a station, or {@code null} for an international one.
   *
   * @param stationId the station identifier, international stations start with {@code INT-}
   * @param name the station name
   * @param lon the station longitude, when known
   * @param lat the station latitude, when known
   * @return the region, or {@code null} when international
   */
  public static @Nullable RegionCode regionOfStation(
      String stationId, String name, @Nullable Double lon, @Nullable Double lat) {
    if (isInternational(stationId, name)) {
      return null;
    }
    var n = normalize(name);
    if (containsAny(n, BRETAGNE)) return RegionCode.BRE;
    if (containsAny(n, GRAND_EST)) return RegionCode.GES;
    if (containsAny(n, HAUTS_DE_FRANCE)) return RegionCode.HDF;
    if (containsAny(n, ARA)) return RegionCode.ARA;
    if (containsAny(n, PAC)) return RegionCode.PAC;
    if (containsAny(n, NAQ)) return RegionCode.NAQ;
    if (containsAny(n, OCC)) return RegionCode.OCC;
    if (containsAny(n, PDL)) return RegionCode.PDL;
    if (containsAny(n, NORMANDIE)) return RegionCode.NOR;
    if (containsAny(n, CVL)) return RegionCode.CVL;
    if (containsAny(n, BFC)) return RegionCode.BFC;
    if (containsAny(n, IDF)) return RegionCode.IDF;
    if (lon != null && lat != null) {
      return regionFromCoordinates(lon, lat);
    }
    return RegionCode.IDF;
  }

  /**
   * Returns the region of a point from approximate bounding boxes, defaulting to Ile-de-France.
   *
   * @param lon the longitude
   * @param lat the latitude
   * @return the region
   */
  public static RegionCode regionFromCoordinates(double lon, double lat) {
    if (lon < -1.1 && lat > 47.1 && lat < 49.0) return RegionCode.BRE;
    if (lon > 4.8 && lat > 47.4) return RegionCode.GES;
    if (lon >= 1.5 && lon <= 3.4 && lat >= 48.1 && lat <= 49.25) return RegionCode.IDF;
    if (lat >= 49.2) return RegionCode.HDF;
    if (lon <= 1.8 && lat >= 48.4 && lat <= 49.8) return RegionCode.NOR;
    if (lon < 0.2 && lat >= 46.5 && lat <= 48.5) return RegionCode.PDL;
    if (lon >= 0.2 && lon <= 3.2 && lat >= 46.4 && lat <= 48.9) return RegionCode.CVL;
    if (lon >= 2.8 && lon <= 7.2 && lat >= 46.3 && lat <= 48.3) return RegionCode.BFC;
    if (lon >= 3.8 && lat >= 44.2 && lat <= 46.5) return RegionCode.ARA;
    // Corse first: the wider PAC box below would otherwise swallow it.
    if (lon >= 8.5 && lat <= 43.1) return RegionCode.COR;
    if (lon >= 4.5 && lat <= 44.5) return RegionCode.PAC;
    if (lon < 1.0 && lat <= 46.5) return RegionCode.NAQ;
    if (lon >= 0.0 && lon <= 5.0 && lat <= 45.0) return RegionCode.OCC;
    return RegionCode.IDF;
  }

  private static boolean isInternational(String stationId, String name) {
    if (stationId.startsWith("INT-")) {
      return true;
    }
    return containsAny(normalize(name), INTERNATIONAL_KEYWORDS);
  }

  private static void addIfFrench(Set<RegionCode> visited, @Nullable RegionCode region) {
    if (region != null) {
      visited.add(region);
    }
  }

  private static boolean containsAny(String normalizedName, List<String> keywords) {
    for (var keyword : keywords) {
      if (normalizedName.contains(keyword)) {
        return true;
      }
    }
    return false;
  }

  private static String normalize(String name) {
    return Normalizer.normalize(name, Normalizer.Form.NFD)
        .replaceAll("\\p{M}", "")
        .toLowerCase(Locale.ROOT);
  }

  private static List<String> keywords(String... values) {
    return List.of(values);
  }
}
