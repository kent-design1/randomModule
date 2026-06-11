# LuckyMix

A Next.js EuroMillions companion app that generates interactive ticket ideas and now calculates hot/cold number pools from real draw-history data.

## What changed

- Added `/api/stats`, a Next.js API route that fetches EuroMillions draw history from `https://euromillions.api.pedromealha.dev/v1/draws`.
- Added a fallback to the older `/draws` endpoint.
- Added robust parsing for common draw-history JSON shapes.
- Automatically computes:
  - hot main numbers
  - cold main numbers
  - hot Lucky Stars
  - cold Lucky Stars
  - latest parsed draw
  - total number of parsed draws
- The generator now uses the live computed pools instead of placeholder constants whenever the API is reachable.
- The UI includes a refresh button, live stats status, top hot numbers, latest parsed draw, and error fallback.

## Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Important note

Historical frequency does not predict future draws. EuroMillions is random; the stats are for entertainment, tracking, and responsible play.
