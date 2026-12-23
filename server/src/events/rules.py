"""How patient we are with a listener that does not answer."""

from datetime import timedelta

# After this many failed tries we stop, and a person has to look at it.
MAXIMUM_ATTEMPTS = 6

# Delivered events are kept this long, in case someone wants to know what happened.
KEEP_DELIVERED_DAYS = 14


def wait_before_next_attempt(failed_attempts: int) -> timedelta | None:
    """Says how long to wait after this many failed tries, or nothing when it is time to stop.

    The wait doubles each time: 1, 2, 4, 8, and 16 minutes. A short hiccup is over quickly, and
    a service that is really down is not called all day long.
    """
    if failed_attempts >= MAXIMUM_ATTEMPTS:
        return None
    return timedelta(minutes=2 ** (failed_attempts - 1))
