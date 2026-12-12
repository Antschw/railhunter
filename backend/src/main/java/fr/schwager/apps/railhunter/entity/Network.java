package fr.schwager.apps.railhunter.entity;

/** The two railway networks a journey can belong to. */
public enum Network {
  /** The French national network. */
  NATIONAL(27_080),
  /** Metro, RER, suburban trains and tramways of Ile-de-France. */
  IDF(2_087);

  private final int totalKm;

  Network(int totalKm) {
    this.totalKm = totalKm;
  }

  /**
   * Returns the length of the whole network, the reference of every coverage percentage.
   *
   * @return the length in kilometres
   */
  public int totalKm() {
    return totalKm;
  }
}
