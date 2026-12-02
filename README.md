# SONAR 2.0 site

Static Vite site showcasing SONAR 2.0 (archaeological anomaly detection on Amazon LiDAR).

## Data

`public/data/` is committed. To regenerate it (downloads raw rasters into `scripts/.cache/`, skipping files already present):

    python3 -m venv .venv && .venv/bin/pip install -r scripts/requirements.txt && .venv/bin/python scripts/prepare_data.py

or `npm run data` (uses `.venv/bin/python` if present).

## Develop

    npm install
    npm run dev

Node 21+ is needed to run the tests (`npm test`).
