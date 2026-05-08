# disruption_feed.py — Simulated Disruption Feed Engine
# Replaces the paid Twitter/X API with a deterministic mock that behaves
# identically to a real Tweepy search response. Swap _fetch_real_tweets()
# back in when you have API credentials.

import random
import time
import hashlib
from datetime import datetime, timedelta, timezone
from typing import Optional

# ── Simulated tweet corpus ────────────────────────────────────────────────────
_TWEET_TEMPLATES = [
    # Accidents
    ("accident",  "Major accident on {road}, avoid if possible! #traffic #alert",          4),
    ("accident",  "Car crash reported near {landmark}. Police on scene.",                  3),
    ("accident",  "Minor fender-bender at {intersection} causing slight slowdown.",         1),
    # Delays
    ("delay",     "Massive delay on {road} due to {reason}. 45min wait. #commute",        4),
    ("delay",     "Signal failure at {landmark} — trains running 20 min late.",            3),
    ("delay",     "Road works on {road} causing minor disruption. Use alternate route.",   2),
    # Congestion
    ("congestion","Heavy congestion near {landmark}. Standstill traffic. #gridlock",       4),
    ("congestion","Traffic building up at {intersection}. Expect delays.",                 2),
    # Clear
    ("clear",     "Roads clear near {landmark} after earlier incident.",                   0),
    ("clear",     "Traffic moving freely on {road} now. Incident cleared.",                0),
]

_ROADS       = ["MG Road", "Outer Ring Road", "Hosur Road", "Bellary Road",
                "Old Airport Road", "NH 44", "Tumkur Road", "Mysore Road"]
_LANDMARKS   = ["Silk Board Junction", "KR Puram Bridge", "Hebbal Flyover",
                "Marathahalli Bridge", "Electronic City", "Whitefield Signal"]
_INTERSECTIONS = ["Koramangala 5th Block", "Indiranagar 100ft Road",
                  "Jayanagar 4th Block", "JP Nagar Signal", "Sarjapur Junction"]
_REASONS     = ["a water main burst", "ongoing Metro work",
                "a VIP motorcade", "road resurfacing", "a lorry breakdown"]

_SEED_USERS = ["commuter_blr", "traffic_watch_in", "namma_roads",
               "bengaluru_updates", "peak_hour_alerts", "road_reporter_in"]


def _make_tweet(template: tuple, lat: float, lon: float, offset_minutes: int = 0) -> dict:
    keyword, text_template, severity = template

    text = text_template.format(
        road         = random.choice(_ROADS),
        landmark     = random.choice(_LANDMARKS),
        intersection = random.choice(_INTERSECTIONS),
        reason       = random.choice(_REASONS),
    )

    ts   = datetime.now(timezone.utc) - timedelta(minutes=offset_minutes)
    uid  = hashlib.md5(f"{text}{ts.isoformat()}".encode()).hexdigest()[:12]

    # Jitter coordinates ±0.02° (~2 km) around the requested point
    jitter = lambda v: round(v + random.uniform(-0.02, 0.02), 6)

    return {
        "id":          uid,
        "text":        text,
        "keyword":     keyword,
        "severity":    severity,          # 0 = clear, 1-2 = minor, 3-4 = major
        "author":      random.choice(_SEED_USERS),
        "created_at":  ts.isoformat(),
        "coordinates": {"lat": jitter(lat), "lon": jitter(lon)},
        "source":      "simulated_feed",
    }


# ── Public API ─────────────────────────────────────────────────────────────────

def get_disruptions(
    lat: float,
    lon: float,
    radius_km: float = 5.0,
    max_results: int = 10,
    keywords: Optional[list[str]] = None,
) -> dict:
    """
    Return a simulated disruption feed for the given coordinates.

    Parameters
    ----------
    lat, lon      : Centre of the search area.
    radius_km     : Conceptual radius (used to label the response).
    max_results   : How many tweets to return (capped at 20).
    keywords      : Filter by keyword list, e.g. ["accident", "delay"].

    Returns
    -------
    {
        "query_lat": ..., "query_lon": ..., "radius_km": ...,
        "total":     int,
        "alerts":    [ { tweet_dict }, ... ],
        "summary":   { "max_severity": int, "dominant_keyword": str }
    }
    """
    keywords    = keywords or ["accident", "delay", "congestion", "clear"]
    max_results = min(max_results, 20)

    # Seed randomness with coordinates + minute-bucket for repeatability
    seed = int(lat * 1000) + int(lon * 1000) + int(time.time() // 60)
    random.seed(seed)

    # Pick templates that match requested keywords
    pool = [t for t in _TWEET_TEMPLATES if t[0] in keywords]
    if not pool:
        pool = _TWEET_TEMPLATES

    tweets = []
    for i in range(max_results):
        template       = random.choice(pool)
        offset_minutes = random.randint(0, 59)   # posted within last hour
        tweets.append(_make_tweet(template, lat, lon, offset_minutes))

    # Sort newest → oldest
    tweets.sort(key=lambda t: t["created_at"], reverse=True)

    severities = [t["severity"] for t in tweets]
    kw_counts  = {}
    for t in tweets:
        kw_counts[t["keyword"]] = kw_counts.get(t["keyword"], 0) + 1
    dominant_kw = max(kw_counts, key=kw_counts.get)

    return {
        "query_lat":  lat,
        "query_lon":  lon,
        "radius_km":  radius_km,
        "total":      len(tweets),
        "alerts":     tweets,
        "summary": {
            "max_severity":      max(severities),
            "dominant_keyword":  dominant_kw,
            "keyword_breakdown": kw_counts,
        },
    }