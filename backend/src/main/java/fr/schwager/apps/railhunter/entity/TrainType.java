package fr.schwager.apps.railhunter.entity;

/** The kinds of train a journey can be made with, each belonging to one network. */
public enum TrainType {
  TGV(Network.NATIONAL),
  TER(Network.NATIONAL),
  NIGHT_TRAIN(Network.NATIONAL),
  INTERCITES(Network.NATIONAL),
  METRO(Network.IDF),
  RER(Network.IDF),
  TRANSILIEN(Network.IDF),
  TRAMWAY(Network.IDF);

  private final Network network;

  TrainType(Network network) {
    this.network = network;
  }

  /**
   * Returns the network this kind of train runs on.
   *
   * @return the network
   */
  public Network network() {
    return network;
  }
}
