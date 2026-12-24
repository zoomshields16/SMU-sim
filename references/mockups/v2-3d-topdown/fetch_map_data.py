"""Download SMU-area map data from OpenStreetMap and convert it to data.json.

Usage:
    python fetch_map_data.py                  # download fresh data, then convert
    python fetch_map_data.py --input osm.json # convert an already-downloaded file

Map data (c) OpenStreetMap contributors, available under the ODbL.
"""
import argparse
import json
import math
import urllib.parse
import urllib.request
from pathlib import Path

OVERPASS_URL = "https://overpass-api.de/api/interpreter"
BBOX = "32.8325,-96.7960,32.8525,-96.7700"  # south, west, north, east
QUERY = f"""[out:json][timeout:120];(
way["building"]({BBOX});way["highway"]({BBOX});way["leisure"]({BBOX});way["landuse"]({BBOX});
way["amenity"="parking"]({BBOX});way["natural"]({BBOX});node["natural"="tree"]({BBOX});
relation["building"]({BBOX});relation["leisure"~"stadium|track"]({BBOX});way["amenity"="fountain"]({BBOX});node["man_made"="flagpole"]({BBOX});
nwr["name"~"Shug|Mockingbird Station|Dallas Hall|Fondren Library|Moody Coliseum|Ford Stadium|Perkins Chapel",i]({BBOX});
);out geom;"""

# Local coordinates: meters from this point, x = east, z = south.
LAT0, LON0 = 32.8420, -96.7830
KX = math.cos(math.radians(LAT0)) * 111320
KZ = 110540

BUILDING_HEIGHTS = {
    "house": 7, "detached": 7, "residential": 8, "garage": 3.5, "shed": 3, "apartments": 14,
    "university": 15, "school": 14, "dormitory": 16, "parking": 13, "commercial": 11, "retail": 8,
    "office": 18, "church": 14, "chapel": 12, "grandstand": 16, "roof": 5, "yes": 8,
}
ROAD_WIDTHS = {
    "motorway": 16, "motorway_link": 8, "trunk": 14, "primary": 14, "secondary": 13, "secondary_link": 7,
    "tertiary": 11, "tertiary_link": 6, "residential": 8, "unclassified": 8, "living_street": 6,
    "service": 4.5, "pedestrian": 5, "footway": 2.4, "path": 2, "cycleway": 2.4,
}
LANDMARKS = ["shug", "dallas hall", "fondren library", "moody coliseum", "ford stadium", "perkins chapel", "mockingbird station"]


def download() -> dict:
    body = urllib.parse.urlencode({"data": QUERY}).encode()
    req = urllib.request.Request(OVERPASS_URL, data=body, headers={"User-Agent": "campus-map-preview/0.1", "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=180) as resp:
        return json.load(resp)


def to_xy(lat, lon):
    return [round((lon - LON0) * KX, 1), round(-(lat - LAT0) * KZ, 1)]


def ring(geom):
    return [to_xy(g["lat"], g["lon"]) for g in geom if g]


def height(tags, default):
    try:
        if "height" in tags:
            return float(str(tags["height"]).split()[0])
        if "building:levels" in tags:
            return float(tags["building:levels"]) * 3.6 + 1
    except ValueError:
        pass
    return default


def center(bounds):
    return to_xy((bounds["minlat"] + bounds["maxlat"]) / 2, (bounds["minlon"] + bounds["maxlon"]) / 2)


def building(tags, pts):
    kind = tags["building"]
    return {
        "k": kind,
        "h": round(height(tags, BUILDING_HEIGHTS.get(kind, 8)), 1),
        "p": pts[:-1] if pts[0] == pts[-1] else pts,
        "n": tags.get("name", ""),
    }


def convert(osm: dict) -> dict:
    out = {"buildings": [], "roads": [], "areas": [], "trees": [], "pois": []}
    seen = set()
    for e in osm["elements"]:
        tags = e.get("tags", {})
        if e["type"] == "node":
            if tags.get("natural") == "tree":
                out["trees"].append(to_xy(e["lat"], e["lon"]))
            if "name" in tags or tags.get("man_made") == "flagpole":
                out["pois"].append({"name": tags.get("name", "Flagpole"), "p": to_xy(e["lat"], e["lon"])})
            continue
        if e["type"] == "relation":
            if "bounds" in e and "name" in tags:
                out["pois"].append({"name": tags["name"], "p": center(e["bounds"])})
            # Shapes with holes in them, like a building around a courtyard or a running track.
            outers = [ring(m["geometry"]) for m in e.get("members", []) if m.get("role") == "outer" and "geometry" in m]
            holes = [ring(m["geometry"])[:-1] for m in e.get("members", []) if m.get("role") == "inner" and "geometry" in m]
            for pts in outers:
                if len(pts) < 4 or pts[0] != pts[-1]:
                    continue
                if "building" in tags:
                    out["buildings"].append({**building(tags, pts), "holes": holes})
                elif tags.get("leisure") in ("stadium", "track"):
                    out["areas"].append({"k": tags["leisure"], "p": pts[:-1], "holes": holes})
            continue
        if "geometry" not in e or e["id"] in seen:
            continue
        seen.add(e["id"])
        pts = ring(e["geometry"])
        name = tags.get("name", "")
        if name and "bounds" in e and any(s in name.lower() for s in LANDMARKS):
            out["pois"].append({"name": name, "p": center(e["bounds"])})
        if "building" in tags and len(pts) >= 4:
            out["buildings"].append(building(tags, pts))
        elif tags.get("highway") in ROAD_WIDTHS:
            out["roads"].append({"k": tags["highway"], "w": ROAD_WIDTHS[tags["highway"]], "p": pts})
        else:
            kind = tags.get("leisure") or tags.get("landuse") or tags.get("natural") or (
                tags["amenity"] if tags.get("amenity") in ("parking", "fountain") else None
            )
            if kind and len(pts) >= 4 and pts[0] == pts[-1]:
                area = {"k": kind, "p": pts[:-1]}
                if "sport" in tags:
                    area["sport"] = tags["sport"]
                out["areas"].append(area)
    return out


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--input", type=Path, help="convert this downloaded Overpass JSON instead of downloading")
    parser.add_argument("--output", type=Path, default=Path(__file__).with_name("data.json"))
    args = parser.parse_args()

    osm = json.loads(args.input.read_text()) if args.input else download()
    data = convert(osm)
    args.output.write_text(json.dumps(data, separators=(",", ":")))
    print({k: len(v) for k, v in data.items()}, "->", args.output)


if __name__ == "__main__":
    main()
