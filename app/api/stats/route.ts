import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EURO_API_URL = "https://euromillions.api.pedromealha.dev/v1/draws";
const FALLBACK_API_URL = "https://euromillions.api.pedromealha.dev/draws";
const MAIN_RANGE = Array.from({ length: 50 }, (_, i) => i + 1);
const STAR_RANGE = Array.from({ length: 12 }, (_, i) => i + 1);
const CACHE_TTL_MS = 1000 * 60 * 60 * 6;

// In-memory cache. This prevents repeated API hits while the Next server is running.
let memoryCache: StatsResponse | null = null;
let memoryCacheTime = 0;

type Draw = {
  date?: string;
  timestamp: number;
  numbers: number[];
  stars: number[];
};

type FrequencyItem = {
  number: number;
  count: number;
  lastSeen?: string;
};

type StatsResponse = {
  source: string;
  drawCount: number;
  updatedAt: string;
  latestDraw?: { date?: string; numbers: number[]; stars: number[] };
  hotMain: FrequencyItem[];
  coldMain: FrequencyItem[];
  hotStars: FrequencyItem[];
  coldStars: FrequencyItem[];
  warning?: string;
  disclaimer: string;
};

function asNumberArray(value: unknown): number[] {
  if (Array.isArray(value)) {
    return value.map((item) => Number(item)).filter((item) => Number.isInteger(item));
  }

  if (typeof value === "string") {
    return value
      .split(/[,;|\s-]+/)
      .map((item) => Number(item.trim()))
      .filter((item) => Number.isInteger(item));
  }

  return [];
}

function getByPath(source: Record<string, unknown>, paths: string[]) {
  for (const path of paths) {
    const value = path.split(".").reduce<unknown>((current, key) => {
      if (current && typeof current === "object" && key in current) {
        return (current as Record<string, unknown>)[key];
      }
      return undefined;
    }, source);

    if (value !== undefined && value !== null) return value;
  }

  return undefined;
}

function extractDraws(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== "object") return [];

  const objectPayload = payload as Record<string, unknown>;
  const possibleArrays = [
    objectPayload.draws,
    objectPayload.data,
    objectPayload.results,
    objectPayload.items,
    objectPayload.response,
  ];

  for (const value of possibleArrays) {
    if (Array.isArray(value)) return value;
  }

  return [];
}

function parseDrawDate(value: unknown): { label?: string; timestamp: number } {
  if (value === undefined || value === null) return { timestamp: 0 };

  const raw = String(value).trim();
  if (!raw) return { timestamp: 0 };

  // ISO-like formats are handled directly.
  const direct = Date.parse(raw);
  if (!Number.isNaN(direct)) return { label: raw.slice(0, 10), timestamp: direct };

  // Common API formats: DD-MM-YYYY, DD/MM/YYYY, DD.MM.YYYY.
  const dmy = raw.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (dmy) {
    const [, dd, mm, yyyy] = dmy;
    const iso = `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
    return { label: iso, timestamp: Date.parse(`${iso}T00:00:00Z`) };
  }

  return { label: raw, timestamp: 0 };
}

function normalizeDraw(raw: unknown): Draw | null {
  if (!raw || typeof raw !== "object") return null;

  const item = raw as Record<string, unknown>;

  const numbers = asNumberArray(
    getByPath(item, [
      "numbers",
      "mainNumbers",
      "main_numbers",
      "balls",
      "winningNumbers",
      "winning_numbers",
      "result.numbers",
      "result.mainNumbers",
    ])
  ).filter((number) => number >= 1 && number <= 50);

  const stars = asNumberArray(
    getByPath(item, [
      "stars",
      "luckyStars",
      "lucky_stars",
      "luckyStarsNumbers",
      "lucky_stars_numbers",
      "result.stars",
      "result.luckyStars",
    ])
  ).filter((number) => number >= 1 && number <= 12);

  const fallbackNumberFields = ["n1", "n2", "n3", "n4", "n5", "number1", "number2", "number3", "number4", "number5"];
  const fallbackStarFields = ["s1", "s2", "star1", "star2", "lucky_star1", "lucky_star2"];

  const fallbackNumbers = fallbackNumberFields
    .map((field) => Number(item[field]))
    .filter((number) => Number.isInteger(number) && number >= 1 && number <= 50);

  const fallbackStars = fallbackStarFields
    .map((field) => Number(item[field]))
    .filter((number) => Number.isInteger(number) && number >= 1 && number <= 12);

  const finalNumbers = numbers.length >= 5 ? numbers.slice(0, 5) : fallbackNumbers.slice(0, 5);
  const finalStars = stars.length >= 2 ? stars.slice(0, 2) : fallbackStars.slice(0, 2);

  if (finalNumbers.length !== 5 || finalStars.length !== 2) return null;

  const rawDate = getByPath(item, ["date", "drawDate", "draw_date", "createdAt", "created_at"]);
  const parsedDate = parseDrawDate(rawDate);

  return {
    date: parsedDate.label,
    timestamp: parsedDate.timestamp,
    numbers: finalNumbers.sort((a, b) => a - b),
    stars: finalStars.sort((a, b) => a - b),
  };
}

function buildFrequency(draws: Draw[], range: number[], key: "numbers" | "stars") {
  const stats = new Map<number, FrequencyItem>();

  range.forEach((number) => stats.set(number, { number, count: 0 }));

  for (const draw of draws) {
    for (const value of draw[key]) {
      const current = stats.get(value);
      if (!current) continue;
      current.count += 1;
      // Draws are sorted newest first, so this is truly the most recent date.
      if (!current.lastSeen && draw.date) current.lastSeen = draw.date;
    }
  }

  return Array.from(stats.values()).sort((a, b) => b.count - a.count || a.number - b.number);
}

async function fetchDrawHistory(url: string) {
    const response = await fetch(url, {
        headers: {
            accept: "application/json",
            "user-agent": "LuckyMix demo app - responsible EuroMillions stats",
        },
        cache: "no-store",
    });

    if (!response.ok) {
        throw new Error(`EuroMillions API responded with ${response.status}`);
    }

    return response.json();
}

function buildStats(payload: unknown, sourceUrl: string): StatsResponse {
  const draws = (extractDraws(payload).map(normalizeDraw).filter(Boolean) as Draw[]).sort(
    (a, b) => b.timestamp - a.timestamp
  );

  if (!draws.length) {
    throw new Error("Could not parse draw history from the selected API.");
  }

  const mainFrequency = buildFrequency(draws, MAIN_RANGE, "numbers");
  const starFrequency = buildFrequency(draws, STAR_RANGE, "stars");
  const coldMain = [...mainFrequency].sort((a, b) => a.count - b.count || a.number - b.number);
  const coldStars = [...starFrequency].sort((a, b) => a.count - b.count || a.number - b.number);
  const latest = draws[0];

  return {
    source: sourceUrl,
    drawCount: draws.length,
    updatedAt: new Date().toISOString(),
    latestDraw: latest ? { date: latest.date, numbers: latest.numbers, stars: latest.stars } : undefined,
    hotMain: mainFrequency,
    coldMain,
    hotStars: starFrequency,
    coldStars,
    disclaimer:
      "Historical frequency is not a prediction. EuroMillions draws are random; these stats are for entertainment and tracking only.",
  };
}

export async function GET() {
  const now = Date.now();

  if (memoryCache && now - memoryCacheTime < CACHE_TTL_MS) {
    return NextResponse.json({ ...memoryCache, cache: "memory" });
  }

  try {
    let payload: unknown;
    let sourceUrl = EURO_API_URL;

    try {
      payload = await fetchDrawHistory(EURO_API_URL);
    } catch {
      sourceUrl = FALLBACK_API_URL;
      payload = await fetchDrawHistory(FALLBACK_API_URL);
    }

    const stats = buildStats(payload, sourceUrl);
    memoryCache = stats;
    memoryCacheTime = now;

    return NextResponse.json({ ...stats, cache: "fresh" });
  } catch (error) {
    if (memoryCache) {
      return NextResponse.json({
        ...memoryCache,
        cache: "stale",
        warning: error instanceof Error ? error.message : "Live API failed; using cached stats.",
      });
    }

    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Unknown stats error",
        disclaimer:
          "Could not fetch live draw history. Wait a bit before refreshing, or add your own API key/source in app/api/stats/route.ts.",
      },
      { status: 502 }
    );
  }
}
