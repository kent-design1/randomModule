# LuckyMix — EuroMillions Smart Randomizer

LuckyMix is a modern, interactive EuroMillions number generator built with **Next.js**.  
It helps users generate valid EuroMillions tickets using different randomized modes such as pure random, hot-number mix, cold-number mix, personal numbers, anti-crowd logic, and hybrid smart generation.

The app is designed for **entertainment and responsible play only**. It does not predict lottery results.

---

## Features

- Generate valid EuroMillions tickets:
  - 5 main numbers from 1–50
  - 2 Lucky Stars from 1–12

- Multiple generator modes:
  - Pure Random
  - Hot Top-K
  - Cold Mix
  - Personal Mix
  - Anti-Crowd
  - Hybrid Smart

- Live historical draw statistics:
  - Hot main numbers
  - Cold main numbers
  - Hot Lucky Stars
  - Cold Lucky Stars
  - Latest parsed draw
  - Total historical draws loaded

- Personal number input:
  - Add your own lucky main numbers
  - Add your own lucky stars

- Weekly budget control:
  - Set weekly lotto budget
  - Set cost per ticket
  - Track estimated spending

- Match checker:
  - Paste latest draw numbers
  - Compare saved tickets
  - See how many main numbers and stars matched

- Saved ticket history using browser localStorage

- Responsive dark jackpot-style UI

---

## Important Disclaimer

EuroMillions draws are random.

Historical hot and cold numbers are based on past frequency only. They do **not** increase the chance of winning and do **not** predict future results.

LuckyMix is for entertainment, tracking, and responsible play only.

---

## Tech Stack

- Next.js
- React
- TypeScript
- Tailwind CSS / custom global CSS
- Next.js API Routes
- Browser localStorage

---

## Project Structure

```txt
luckymix-app/
├── app/
│   ├── api/
│   │   └── stats/
│   │       └── route.ts
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx
├── package.json
├── tsconfig.json
├── next.config.ts
└── README.md
