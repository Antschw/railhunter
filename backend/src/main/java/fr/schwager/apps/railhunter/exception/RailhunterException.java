package fr.schwager.apps.railhunter.exception;

/** A request the application refuses, with a stable reason the client translates. */
public class RailhunterException extends RuntimeException {

  private final Reason reason;

  /**
   * Creates the refusal.
   *
   * @param reason why the request is refused
   */
  public RailhunterException(Reason reason) {
    super(reason.name());
    this.reason = reason;
  }

  /**
   * Returns why the request is refused.
   *
   * @return the reason
   */
  public Reason reason() {
    return reason;
  }

  /** The closed set of refusals, each with its HTTP status. */
  public enum Reason {
    /** The journey does not exist, or belongs to another account. */
    TRIP_NOT_FOUND(404),
    /** The account has no journey to be compared with. */
    TRAVELLER_NOT_FOUND(404),
    /** A station is unknown on the requested network. */
    STATION_NOT_FOUND(422),
    /** Departure and arrival are the same station. */
    SAME_STATION(422),
    /** The kind of train does not run on the requested network. */
    TRAIN_TYPE_MISMATCH(422),
    /** No train of that kind links the two stations without a change. */
    NO_DIRECT_SERVICE(422),
    /** The line is missing, unknown, or does not serve both stations. */
    LINE_MISMATCH(422),
    /** The tracks do not link the two stations. */
    NO_ROUTE(422);

    private final int status;

    Reason(int status) {
      this.status = status;
    }

    /**
     * Returns the HTTP status of this refusal.
     *
     * @return the status
     */
    public int status() {
      return status;
    }
  }
}
