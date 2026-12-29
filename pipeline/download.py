"""Fetch the raw inputs into data/input/. Files already there are kept."""

import subprocess

from paths import INPUT

WPP = "https://population.un.org/wpp/assets/Excel%20Files/1_Indicator%20(Standard)/CSV_FILES/"
FILES = {
    "owid-population.csv": "https://ourworldindata.org/grapher/population-long-run-with-projections.csv"
    "?csvType=full&useColumnShortNames=true",
    "wpp-total.csv.gz": WPP + "WPP2024_TotalPopulationBySex.csv.gz",
    "wpp-indicators.csv.gz": WPP + "WPP2024_Demographic_Indicators_Medium.csv.gz",
    "ne-countries-50m.geojson": "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/"
    "v5.1.2/geojson/ne_50m_admin_0_countries.geojson",
}

if __name__ == "__main__":
    INPUT.mkdir(parents=True, exist_ok=True)
    for name, url in FILES.items():
        path = INPUT / name
        if not path.exists():
            part = path.with_suffix(".part")
            subprocess.run(["curl", "-fsSL", "-o", str(part), url], check=True)
            part.rename(path)
        print(f"{name}: {path.stat().st_size:,} bytes")
