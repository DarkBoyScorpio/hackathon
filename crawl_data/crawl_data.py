import requests
import json

overpass_url = "https://overpass-api.de/api/interpreter"

query = """
[out:json][timeout:300];

area["ISO3166-2"="VN-SG"]->.searchArea;

(
  node["amenity"="school"](area.searchArea);
  way["amenity"="school"](area.searchArea);
  relation["amenity"="school"](area.searchArea);
);

out center;
"""

headers = {"User-Agent": "school-mapper/1.0"}

response = requests.post(overpass_url, data=query, headers=headers)
data = response.json()

schools = []

for el in data["elements"]:
    lat = el.get("lat") or el.get("center", {}).get("lat")
    lon = el.get("lon") or el.get("center", {}).get("lon")

    if lat and lon:
        schools.append({
            "name": el.get("tags", {}).get("name", "Unknown School"),
            "lat": lat,
            "lon": lon
        })

with open("schools.json", "w", encoding="utf-8") as f:
    json.dump(schools, f, ensure_ascii=False, indent=2)

print("Saved:", len(schools))