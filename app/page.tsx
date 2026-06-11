"use client";

import { useEffect, useMemo, useState } from "react";

type Mode = "pure" | "hot" | "cold" | "personal" | "anticrowd" | "hybrid";

type Ticket = {
  id: string;
  mode: Mode;
  main: number[];
  stars: number[];
  createdAt: string;
  recipe: string[];
};

type MatchResult = {
  mainMatches: number;
  starMatches: number;
  label: string;
};

const FALLBACK_HOT_MAIN = [17, 21, 23, 27, 35, 42, 44, 19, 5, 38, 7, 15, 34, 40, 48];
const FALLBACK_COLD_MAIN = [1, 4, 11, 16, 22, 28, 31, 33, 37, 45, 46, 49, 50];
const FALLBACK_HOT_STARS = [3, 5, 8, 9, 11];
const FALLBACK_COLD_STARS = [1, 2, 4, 6, 12];

type FrequencyItem = {
  number: number;
  count: number;
  lastSeen?: string;
};

type DrawStats = {
  source: string;
  drawCount: number;
  updatedAt: string;
  latestDraw?: { date?: string; numbers: number[]; stars: number[] };
  hotMain: FrequencyItem[];
  coldMain: FrequencyItem[];
  hotStars: FrequencyItem[];
  coldStars: FrequencyItem[];
  cache?: "fresh" | "memory" | "stale";
  warning?: string;
  disclaimer: string;
};

const modeConfig: Record<Mode, { title: string; emoji: string; description: string }> = {
  pure: { title: "Pure Random", emoji: "🎲", description: "Every number is fully randomized." },
  hot: { title: "Hot Top-K", emoji: "🔥", description: "Forces 1–3 numbers from historically frequent pools." },
  cold: { title: "Cold Mix", emoji: "❄️", description: "Adds numbers that feel overlooked or less frequent." },
  personal: { title: "Personal Mix", emoji: "❤️", description: "Blends your lucky numbers with clean randomness." },
  anticrowd: { title: "Anti-Crowd", emoji: "👑", description: "Uses more numbers above 31 to avoid birthday-heavy tickets." },
  hybrid: { title: "Hybrid Smart", emoji: "🧠", description: "Personal + hot + cold + random in one polished ticket." },
};

function uniqueRandom(min: number, max: number, excluded: number[] = []) {
  let num = 0;
  do {
    num = Math.floor(Math.random() * (max - min + 1)) + min;
  } while (excluded.includes(num));
  return num;
}

function sample<T>(arr: T[], excluded: T[] = []): T {
  const pool = arr.filter((x) => !excluded.includes(x));
  return pool[Math.floor(Math.random() * pool.length)] ?? arr[0];
}

function cleanNumbers(input: string, max: number) {
  return Array.from(
    new Set(
      input
        .split(/[,.\s-]+/)
        .map((n) => Number(n.trim()))
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= max)
    )
  );
}

function fillMain(numbers: number[]) {
  while (numbers.length < 5) numbers.push(uniqueRandom(1, 50, numbers));
  return numbers.slice(0, 5).sort((a, b) => a - b);
}

function fillStars(stars: number[]) {
  while (stars.length < 2) stars.push(uniqueRandom(1, 12, stars));
  return stars.slice(0, 2).sort((a, b) => a - b);
}

function generateTicket(
  mode: Mode,
  hotK: number,
  personalMain: number[],
  personalStars: number[],
  hotMainPool: number[],
  coldMainPool: number[],
  hotStarPool: number[],
  coldStarPool: number[]
): Ticket {
  const main: number[] = [];
  const stars: number[] = [];
  const recipe: string[] = [];

  if (mode === "pure") {
    recipe.push("5 pure random main numbers", "2 pure random stars");
  }

  if (mode === "hot") {
    const topK = hotMainPool.slice(0, hotK);
    const hotCount = Math.min(3, Math.max(1, Math.ceil(hotK / 5)));
    for (let i = 0; i < hotCount; i++) main.push(sample(topK, main));
    stars.push(sample(hotStarPool));
    recipe.push(`${hotCount} hot number(s) from top ${hotK}`, "1 hot star", "remaining numbers random");
  }

  if (mode === "cold") {
    main.push(sample(coldMainPool, main), sample(coldMainPool, main));
    stars.push(sample(coldStarPool));
    recipe.push("2 cold main numbers", "1 cold star", "remaining numbers random");
  }

  if (mode === "personal") {
    if (personalMain.length) main.push(sample(personalMain, main));
    if (personalMain.length > 1) main.push(sample(personalMain, main));
    if (personalStars.length) stars.push(sample(personalStars, stars));
    recipe.push("1–2 personal numbers", "personal star if available", "remaining numbers random");
  }

  if (mode === "anticrowd") {
    while (main.length < 3) main.push(uniqueRandom(32, 50, main));
    recipe.push("3 numbers above 31", "remaining numbers random", "designed to avoid birthday-heavy picks");
  }

  if (mode === "hybrid") {
    if (personalMain.length) main.push(sample(personalMain, main));
    main.push(sample(hotMainPool.slice(0, hotK), main));
    main.push(sample(coldMainPool, main));
    if (personalStars.length) stars.push(sample(personalStars, stars));
    stars.push(sample(hotStarPool, stars));
    recipe.push("1 personal number", `1 hot number from top ${hotK}`, "1 cold number", "2 random numbers", "personal/hot stars");
  }

  return {
    id: crypto.randomUUID(),
    mode,
    main: fillMain(main),
    stars: fillStars(stars),
    createdAt: new Date().toLocaleString(),
    recipe,
  };
}

function checkMatches(ticket: Ticket, winningMain: number[], winningStars: number[]): MatchResult {
  const mainMatches = ticket.main.filter((n) => winningMain.includes(n)).length;
  const starMatches = ticket.stars.filter((n) => winningStars.includes(n)).length;
  const label = `${mainMatches} main + ${starMatches} star${starMatches === 1 ? "" : "s"}`;
  return { mainMatches, starMatches, label };
}

function Ball({ value, star = false }: { value: number; star?: boolean }) {
  return (
    <div className={`grid h-12 w-12 place-items-center rounded-full text-lg font-black sm:h-14 sm:w-14 ${star ? "star-ball" : "number-ball"}`}>
      {value}
    </div>
  );
}

export default function Home() {
  const [mode, setMode] = useState<Mode>("hybrid");
  const [hotK, setHotK] = useState(10);
  const [personalMainInput, setPersonalMainInput] = useState("9, 17, 24");
  const [personalStarInput, setPersonalStarInput] = useState("3, 11");
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [winningMainInput, setWinningMainInput] = useState("2, 7, 23, 44, 46");
  const [winningStarInput, setWinningStarInput] = useState("3, 5");
  const [weeklyBudget, setWeeklyBudget] = useState(14);
  const [ticketCost, setTicketCost] = useState(3.5);
  const [stats, setStats] = useState<DrawStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsError, setStatsError] = useState("");

  const personalMain = useMemo(() => cleanNumbers(personalMainInput, 50), [personalMainInput]);
  const personalStars = useMemo(() => cleanNumbers(personalStarInput, 12), [personalStarInput]);
  const winningMain = useMemo(() => cleanNumbers(winningMainInput, 50).slice(0, 5), [winningMainInput]);
  const winningStars = useMemo(() => cleanNumbers(winningStarInput, 12).slice(0, 2), [winningStarInput]);

  const hotMainNumbers = useMemo(() => stats?.hotMain.map((item) => item.number) ?? FALLBACK_HOT_MAIN, [stats]);
  const coldMainNumbers = useMemo(() => stats?.coldMain.map((item) => item.number) ?? FALLBACK_COLD_MAIN, [stats]);
  const hotStarNumbers = useMemo(() => stats?.hotStars.map((item) => item.number) ?? FALLBACK_HOT_STARS, [stats]);
  const coldStarNumbers = useMemo(() => stats?.coldStars.map((item) => item.number) ?? FALLBACK_COLD_STARS, [stats]);

  async function refreshStats() {
    setStatsLoading(true);
    setStatsError("");

    try {
      const response = await fetch("/api/stats", { cache: "no-store" });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not load EuroMillions stats");
      }

      setStats(data);
      if (data.warning) setStatsError(data.warning);
    } catch (error) {
      setStatsError(error instanceof Error ? error.message : "Could not load EuroMillions stats");
    } finally {
      setStatsLoading(false);
    }
  }

  useEffect(() => {
    const saved = localStorage.getItem("luckymix-tickets");
    if (saved) setTickets(JSON.parse(saved));
    refreshStats();
  }, []);

  useEffect(() => {
    localStorage.setItem("luckymix-tickets", JSON.stringify(tickets));
  }, [tickets]);

  const spent = tickets.length * ticketCost;
  const remaining = Math.max(weeklyBudget - spent, 0);
  const budgetPercent = Math.min((spent / weeklyBudget) * 100, 100);

  function createTicket(selectedMode = mode) {
    const ticket = generateTicket(selectedMode, hotK, personalMain, personalStars, hotMainNumbers, coldMainNumbers, hotStarNumbers, coldStarNumbers);
    setTickets((prev) => [ticket, ...prev]);
  }

  function generatePack() {
    const packModes: Mode[] = ["pure", "hot", "personal", "anticrowd", "hybrid"];
    const newTickets = packModes.map((m) => generateTicket(m, hotK, personalMain, personalStars, hotMainNumbers, coldMainNumbers, hotStarNumbers, coldStarNumbers));
    setTickets((prev) => [...newTickets, ...prev]);
  }

  const bestTicket = useMemo(() => {
    if (!tickets.length || winningMain.length < 5 || winningStars.length < 2) return null;
    return tickets
      .map((ticket) => ({ ticket, result: checkMatches(ticket, winningMain, winningStars) }))
      .sort((a, b) => b.result.mainMatches + b.result.starMatches * 0.5 - (a.result.mainMatches + a.result.starMatches * 0.5))[0];
  }, [tickets, winningMain, winningStars]);

  return (
    <main className="mx-auto min-h-screen w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <section className="relative overflow-hidden rounded-[2rem] border border-white/15 bg-white/5 p-6 shadow-2xl sm:p-10">
        <div className="absolute right-8 top-8 hidden h-44 w-44 rounded-full bg-pink-500/20 blur-3xl md:block" />
        <div className="absolute bottom-0 left-1/2 h-36 w-72 -translate-x-1/2 rounded-full bg-yellow-300/10 blur-3xl" />

        <div className="relative grid gap-8 lg:grid-cols-[1.1fr_.9fr] lg:items-center">
          <div>
            <p className="mb-3 inline-flex rounded-full border border-yellow-300/30 bg-yellow-300/10 px-4 py-2 text-sm font-bold text-yellow-100">
              EuroMillions smart randomizer · responsible play
            </p>
            <h1 className="max-w-3xl text-5xl font-black tracking-tight sm:text-7xl">
              Lucky<span className="bg-gradient-to-r from-pink-300 via-yellow-200 to-violet-200 bg-clip-text text-transparent">Mix</span>
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-white/72">
              Generate beautiful EuroMillions tickets using pure random, hot top-k, cold, personal, anti-crowd, and hybrid smart modes. No fake prediction — just controlled, interactive, jackpot-energy play.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <button onClick={() => createTicket()} className="rounded-full bg-white px-6 py-3 font-black text-[#11031a] shadow-xl transition hover:scale-105">
                Generate ticket ✨
              </button>
              <button onClick={generatePack} className="rounded-full border border-white/20 bg-white/10 px-6 py-3 font-black text-white transition hover:scale-105 hover:bg-white/15">
                Generate 5-mode pack
              </button>
            </div>
          </div>

          <div className="glass ticket-bg rounded-[2rem] p-5" style={{ animation: "floaty 5s ease-in-out infinite" }}>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className="text-sm text-white/55">Featured mode</p>
                <h2 className="text-2xl font-black">{modeConfig[mode].emoji} {modeConfig[mode].title}</h2>
              </div>
              <div className="rounded-2xl bg-black/25 px-3 py-2 text-sm font-bold text-yellow-100">Top K: {hotK}</div>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {[7, 18, 26, 39, 44].map((n) => <Ball key={n} value={n} />)}
            </div>
            <div className="mt-4 flex gap-2">
              {[3, 11].map((n) => <Ball key={n} value={n} star />)}
            </div>
            <p className="mt-5 text-sm text-white/60">Example only. Use the generator below to create real randomized tickets.</p>
          </div>
        </div>
      </section>

      <section className="mt-6 grid gap-6 lg:grid-cols-[.85fr_1.15fr]">
        <aside className="glass rounded-[2rem] p-5 sm:p-6">
          <h2 className="text-2xl font-black">Generator settings</h2>

          <div className="mt-5 grid gap-3">
            {(Object.keys(modeConfig) as Mode[]).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`rounded-3xl border p-4 text-left transition hover:scale-[1.01] ${mode === m ? "border-yellow-200 bg-yellow-200/15" : "border-white/10 bg-white/5 hover:bg-white/10"}`}
              >
                <div className="flex items-center gap-3">
                  <span className="text-2xl">{modeConfig[m].emoji}</span>
                  <div>
                    <p className="font-black">{modeConfig[m].title}</p>
                    <p className="text-sm text-white/55">{modeConfig[m].description}</p>
                  </div>
                </div>
              </button>
            ))}
          </div>

          <div className="mt-6 rounded-3xl bg-black/20 p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-black text-white/80">Live draw-history stats</p>
                <p className="mt-1 text-xs text-white/45">Hot/cold pools are calculated from historical EuroMillions draws.</p>
              </div>
              <button onClick={refreshStats} disabled={statsLoading} className="rounded-full border border-white/15 bg-white/10 px-3 py-2 text-xs font-black hover:bg-white/15 disabled:opacity-50">
                {statsLoading ? "Loading…" : "Refresh"}
              </button>
            </div>
            <div className="mt-4 grid gap-2 text-xs text-white/60">
              <p>{stats ? `${stats.drawCount} draws loaded${stats.cache ? ` · ${stats.cache} cache` : ""}` : "Using fallback sample pools until live stats load."}</p>
              {stats?.latestDraw && <p>Latest parsed draw: {stats.latestDraw.date || "date unknown"} · {stats.latestDraw.numbers.join("-")} ⭐ {stats.latestDraw.stars.join("-")}</p>}
              {statsError && <p className="text-pink-200">Stats notice: {statsError}</p>}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {hotMainNumbers.slice(0, 10).map((n) => <span key={n} className="rounded-full bg-pink-300/15 px-3 py-1 text-xs font-bold text-pink-100">🔥 {n}</span>)}
            </div>
          </div>

          <div className="mt-4 rounded-3xl bg-black/20 p-4">
            <label className="flex items-center justify-between text-sm font-bold text-white/75">
              Hot Top-K influence <span>{hotK}</span>
            </label>
            <input type="range" min="5" max="20" value={hotK} onChange={(e) => setHotK(Number(e.target.value))} className="mt-3 w-full accent-pink-400" />
            <p className="mt-2 text-xs text-white/45">The app randomly chooses from the first {hotK} hot numbers when hot logic is active. {stats ? "Live/cached stats are active." : "Fallback pools are active."}</p>
          </div>

          <div className="mt-4 grid gap-4 rounded-3xl bg-black/20 p-4">
            <label className="text-sm font-bold text-white/75">Your personal main numbers, 1–50</label>
            <input value={personalMainInput} onChange={(e) => setPersonalMainInput(e.target.value)} className="rounded-2xl border border-white/10 bg-white/10 px-4 py-3 outline-none ring-pink-300/50 focus:ring-4" />
            <label className="text-sm font-bold text-white/75">Your personal Lucky Stars, 1–12</label>
            <input value={personalStarInput} onChange={(e) => setPersonalStarInput(e.target.value)} className="rounded-2xl border border-white/10 bg-white/10 px-4 py-3 outline-none ring-yellow-200/50 focus:ring-4" />
            <div className="flex flex-wrap gap-2 text-xs text-white/60">
              <span>Main detected: {personalMain.join(", ") || "none"}</span>
              <span>· Stars detected: {personalStars.join(", ") || "none"}</span>
            </div>
          </div>
        </aside>

        <section className="grid gap-6">
          <div className="glass rounded-[2rem] p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-2xl font-black">Weekly budget control</h2>
                <p className="mt-1 text-sm text-white/55">This keeps the app fun and prevents lotto from becoming expensive.</p>
              </div>
              <div className="text-right">
                <p className="text-sm text-white/55">Remaining</p>
                <p className="text-3xl font-black text-yellow-100">CHF {remaining.toFixed(2)}</p>
              </div>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-bold text-white/75">Weekly budget CHF
                <input type="number" value={weeklyBudget} onChange={(e) => setWeeklyBudget(Number(e.target.value) || 1)} className="mt-2 w-full rounded-2xl border border-white/10 bg-white/10 px-4 py-3 outline-none" />
              </label>
              <label className="text-sm font-bold text-white/75">Cost per ticket CHF
                <input type="number" step="0.5" value={ticketCost} onChange={(e) => setTicketCost(Number(e.target.value) || 0)} className="mt-2 w-full rounded-2xl border border-white/10 bg-white/10 px-4 py-3 outline-none" />
              </label>
            </div>
            <div className="mt-5 h-4 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-gradient-to-r from-pink-400 via-yellow-300 to-violet-300" style={{ width: `${budgetPercent}%` }} />
            </div>
            <p className="mt-2 text-sm text-white/55">Generated {tickets.length} ticket(s). Estimated spent: CHF {spent.toFixed(2)}.</p>
          </div>

          <div className="glass rounded-[2rem] p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-2xl font-black">Match checker</h2>
                <p className="mt-1 text-sm text-white/55">Paste the latest draw and compare every saved ticket.</p>
              </div>
              {bestTicket && <p className="rounded-2xl bg-yellow-200/15 px-4 py-2 text-sm font-black text-yellow-100">Best: {bestTicket.result.label}</p>}
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <input value={winningMainInput} onChange={(e) => setWinningMainInput(e.target.value)} placeholder="Winning main numbers" className="rounded-2xl border border-white/10 bg-white/10 px-4 py-3 outline-none" />
              <input value={winningStarInput} onChange={(e) => setWinningStarInput(e.target.value)} placeholder="Winning stars" className="rounded-2xl border border-white/10 bg-white/10 px-4 py-3 outline-none" />
            </div>
          </div>
        </section>
      </section>

      <section className="mt-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-3xl font-black">Your tickets</h2>
          <button onClick={() => setTickets([])} className="rounded-full border border-white/15 px-4 py-2 text-sm font-bold text-white/70 hover:bg-white/10">Clear all</button>
        </div>

        {tickets.length === 0 ? (
          <div className="glass rounded-[2rem] p-10 text-center text-white/60">No tickets yet. Generate your first LuckyMix ticket.</div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {tickets.map((ticket) => {
              const result = winningMain.length === 5 && winningStars.length === 2 ? checkMatches(ticket, winningMain, winningStars) : null;
              return (
                <article key={ticket.id} className="glass ticket-bg rounded-[2rem] p-5 transition hover:scale-[1.01]" style={{ animation: "glowPulse 6s ease-in-out infinite" }}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm text-white/50">{ticket.createdAt}</p>
                      <h3 className="text-xl font-black">{modeConfig[ticket.mode].emoji} {modeConfig[ticket.mode].title}</h3>
                    </div>
                    {result && <div className="rounded-2xl bg-black/25 px-4 py-2 text-sm font-black text-yellow-100">{result.label}</div>}
                  </div>

                  <div className="mt-5 flex flex-wrap gap-2">
                    {ticket.main.map((n) => <Ball key={n} value={n} />)}
                    <div className="mx-1 h-14 w-px bg-white/20" />
                    {ticket.stars.map((n) => <Ball key={n} value={n} star />)}
                  </div>

                  <div className="mt-5 flex flex-wrap gap-2">
                    {ticket.recipe.map((r) => (
                      <span key={r} className="rounded-full bg-white/10 px-3 py-1 text-xs text-white/65">{r}</span>
                    ))}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <footer className="mx-auto mt-10 max-w-3xl text-center text-xs leading-6 text-white/45">
        EuroMillions draws are random. Hot and cold numbers are based on historical frequency and do not guarantee future results. This app is for entertainment and responsible play only.
      </footer>
    </main>
  );
}
