"""Hourly limits on saving visits and ratings, so one connection can't flood them.

The counts live in memory, so an IP address is never saved or logged. That only works
with one copy of the API running. With more, they'd need somewhere shared, like Redis.
"""

import logging
from collections import deque
from functools import lru_cache
from ipaddress import IPv6Address, ip_address, ip_network
from math import ceil
from threading import Lock
from time import monotonic

from fastapi import HTTPException, Request

from app.config import get_settings

logger = logging.getLogger(__name__)

HOUR = 3600


class RateLimit:
    """Use as a route dependency. Allows `per_hour` requests from each connection."""

    def __init__(self, per_hour: int):
        self.per_hour = per_hour
        self.hits: dict[str, deque[float]] = {}  # when each connection's requests came in
        self.next_cleanup = 0.0
        self.lock = Lock()  # requests run on several threads at once

    def __call__(self, request: Request) -> None:
        seconds = self.wait(connection_key(client_ip(request)))
        if seconds:
            raise HTTPException(
                429, "Too many requests. Try again later.", {"Retry-After": str(seconds)}
            )

    def wait(self, key: str) -> int:
        """Count a request and return 0, or the seconds left to wait if it's over the limit."""
        now = monotonic()
        with self.lock:
            if now >= self.next_cleanup:
                self._forget_quiet_connections(now)
            hits = self.hits.setdefault(key, deque())
            while hits and hits[0] <= now - HOUR:
                hits.popleft()
            if len(hits) >= self.per_hour:
                return ceil(hits[0] + HOUR - now)
            hits.append(now)
            return 0

    def _forget_quiet_connections(self, now: float) -> None:
        self.hits = {key: hits for key, hits in self.hits.items() if hits[-1] > now - HOUR}
        self.next_cleanup = now + HOUR


def client_ip(request: Request) -> str:
    """The visitor's IP. Behind a proxy it's in a header, which only the proxy can be trusted on."""
    header = get_settings().trusted_proxy_header
    if header:
        # The header can be there more than once, so join them all and keep the order.
        value = ",".join(request.headers.getlist(header))
        if value:
            return value
        warn_about_proxy(f"TRUSTED_PROXY_HEADER is {header}, but requests don't have it")
    elif "x-forwarded-for" in request.headers:
        warn_about_proxy("Requests come through a proxy, but TRUSTED_PROXY_HEADER isn't set")
    return request.client.host if request.client else "unknown"


@lru_cache
def warn_about_proxy(problem: str) -> None:
    """Log each problem once. Until it's fixed, all visitors may share one limit."""
    logger.warning("%s. All visitors may be sharing one hourly limit.", problem)


def connection_key(value: str) -> str:
    # If there's a list, our proxy added the last one. A visitor can make up the rest.
    value = value.rsplit(",", 1)[-1].strip()
    try:
        ip = ip_address(value)
    except ValueError:
        return value
    if isinstance(ip, IPv6Address):
        if ip.ipv4_mapped:
            return str(ip.ipv4_mapped)
        # One home gets a whole block of IPv6 addresses, so count the block.
        return str(ip_network((ip, 64), strict=False))
    return str(ip)


rating_limit = RateLimit(30)
visit_limit = RateLimit(200)
