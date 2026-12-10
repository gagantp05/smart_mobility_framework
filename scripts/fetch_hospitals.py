"""
One-time Overpass API importer for Bengaluru hospitals (amenity=hospital, healthcare=hospital).
Saves deduplicated entries with id, name, lat, lng, address to backend/data/bengaluru_hospitals.json.

Usage:
    python scripts/fetch_hospitals.py
"""
import json
import os
import sys
import urllib.parse
import urllib.request

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT_PATH = os.path.join(ROOT_DIR, "backend", "data", "bengaluru_hospitals.json")

# Bengaluru bbox: south, west, north, east
SOUTH, WEST, NORTH, EAST = 12.82, 77.46, 13.14, 77.78

OVERPASS_URL = "https://overpass-api.de/api/interpreter"
QUERY = f"""
[out:json][timeout:60];
(
  node["amenity"="hospital"]({SOUTH},{WEST},{NORTH},{EAST});
  way["amenity"="hospital"]({SOUTH},{WEST},{NORTH},{EAST});
  relation["amenity"="hospital"]({SOUTH},{WEST},{NORTH},{EAST});
  node["healthcare"="hospital"]({SOUTH},{WEST},{NORTH},{EAST});
  way["healthcare"="hospital"]({SOUTH},{WEST},{NORTH},{EAST});
);
out center tags;
"""


def build_address(tags: dict) -> str:
    parts = [
        tags.get("addr:street"),
        tags.get("addr:suburb") or tags.get("addr:neighbourhood"),
        tags.get("addr:city"),
        tags.get("addr:postcode"),
    ]
    cleaned = [p.strip() for p in parts if p and isinstance(p, str) and p.strip()]
    if cleaned:
        return ", ".join(cleaned)
    return tags.get("addr:full", "").strip()


def main():
    print("Querying Overpass API for Bengaluru hospitals...")
    data = urllib.parse.urlencode({"data": QUERY}).encode("utf-8")
    req = urllib.request.Request(
        OVERPASS_URL,
        data=data,
        headers={"User-Agent": "SmartMobilityFramework/1.0"},
    )
    with urllib.request.urlopen(req, timeout=90) as resp:
        payload = json.loads(resp.read().decode("utf-8"))

    elements = payload.get("elements", [])
    seen_keys = set()
    hospitals = []

    for el in elements:
        tags = el.get("tags") or {}
        name = (tags.get("name") or "").strip()
        if not name:
            continue

        if "lat" in el and "lon" in el:
            lat, lng = float(el["lat"]), float(el["lon"])
        elif "center" in el:
            lat, lng = float(el["center"]["lat"]), float(el["center"]["lon"])
        else:
            continue

        # Deduplicate by normalized name + rounded coordinates (~100m grid)
        dedup_key = (name.lower(), round(lat, 3), round(lng, 3))
        if dedup_key in seen_keys:
            continue
        seen_keys.add(dedup_key)

        hospitals.append({
            "id": f"{el.get('type', 'node')}_{el.get('id')}",
            "name": name,
            "lat": round(lat, 6),
            "lng": round(lng, 6),
            "address": build_address(tags),
        })

    hospitals.sort(key=lambda h: h["name"].lower())
    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(hospitals, f, indent=2, ensure_ascii=False)

    print(f"Imported {len(hospitals)} unique Bengaluru hospitals -> {OUT_PATH}")


if __name__ == "__main__":
    main()
