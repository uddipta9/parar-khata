<p align="center">
  <img src="docs/brand-assets/readme-banner.jpg" alt="Buildathon 2026 by Studio1" width="100%" />
</p>

<h1 align="center">Parar Khata (পাড়ার খাতা)</h1>

<p align="center">Digital Khata &amp; WhatsApp order memory for Kolkata's neighbourhood retail shops — powered by Geniffy.</p>

<p align="center">
  <img src="https://img.shields.io/badge/Buildathon-2026-2f8cff?style=flat-square" alt="Buildathon 2026" />
  <img src="https://img.shields.io/badge/Problem%20statement-PS--02-f26a1b?style=flat-square" alt="Problem statement PS-02" />
  <img src="https://img.shields.io/badge/Memory-Geniffy-17b26a?style=flat-square" alt="Built with Geniffy" />
</p>

<p align="center">
  <a href="#demo">Demo</a> ·
  <a href="#the-problem">Problem</a> ·
  <a href="#how-geniffy-is-used">Geniffy</a> ·
  <a href="#run-it-locally">Run it</a> ·
  <a href="#team">Team</a>
</p>

---

## Demo

| | |
| --- | --- |
| Video (3 minutes) | [Watch 3-minute Demo Video](https://drive.google.com/file/d/1gP8YTPjM1k0nTC3IHwuB1AQ-LpUoCfor/view?usp=sharing) |
| Live app | [https://parar-khata.onrender.com](https://parar-khata.onrender.com) |
| Slides (PDF) | [docs/slides.pdf](docs/slides.pdf) · (editable source: [docs/slides.pptx](docs/slides.pptx)) |
| Problem statement | PS-02 · Digital Khata for Neighbourhood Retail ([all statements](https://www.buildathon.studio1hq.com/problem-statements)) |

## The problem

Kolkata's *para* grocery shops (*mudikhana*) and small neighbourhood retailers take daily orders over WhatsApp in messy English, Banglish, and Bengali while tracking credit (*baki*) in paper notebooks that only the shop owner understands. Regulars write things like *"same as last week, plus 2 kg atta"* or *"ager moto chal dao"*, expecting staff to remember their preferred brands, sealed-pack rules, delivery windows, and unpaid balances. When another counter staff member handles the shift, orders get missed, wrong items go out, and dues go uncollected.

## What we built

**Parar Khata** is an authentic *Lal Khata* shopkeeper desk (not a generic chatbot) that converts WhatsApp messages and Bengali/English voice notes into structured orders, customer ledgers, and daily delivery/collection sheets:

1. **Order & Recall Desk ([OrderWorkspace.tsx](src/app/components/OrderWorkspace.tsx)):** Parses English, Banglish, Hinglish, and Bengali Unicode orders (including *"same as last week, plus 2 kg atta"* and partial/half payments), recalls customer rules and flags pending dues via Geniffy `briefing()`, and builds an editable bill slip.
2. **Khata Ledger & Reminders ([KhataLedgerTab.tsx](src/app/components/KhataLedgerTab.tsx)):** Tracks running *baki*/*jama* balances with one-click **বাংলা** and **English** WhatsApp payment reminder drafts.
3. **Daily Deliveries & Collections ([DailyRunSheet.tsx](src/app/components/DailyRunSheet.tsx)):** Gives the shop owner a daily dispatch list (with remembered delivery windows) and collections queue, plus **Ask Khata** ([RightRail.tsx](src/app/components/RightRail.tsx)) for cited, non-hallucinating lookup across shop memory.

## How Geniffy is used

| Step | What happens | Code |
| --- | --- | --- |
| Save | Stores dated orders, partial payments, brand rules, and settlement promises into the customer's isolated Geniffy space via `mem.memories.add()` | [src/memory/geniffyService.ts](src/memory/geniffyService.ts) |
| Return | Across browser reloads or new counter shifts, `KhataStore` + Geniffy cloud spaces retain every customer's full history and open dues | [src/server/store.ts](src/server/store.ts) |
| Retrieve | Before drafting any order slip, `/api/messages/parse` calls `mem.briefing({ cue })`, and **Ask Khata** calls `mem.ask()` with strict restraint | [src/memory/geniffyService.ts](src/memory/geniffyService.ts), [src/server/index.ts](src/server/index.ts) |
| Continue | Pre-fills repeat items (`same as last time, plus 2 kg atta`), flags `₹450` dues, queues today's delivery, and calls `mem.memories.correct()` when payments arrive | [src/server/index.ts](src/server/index.ts), [src/app/components/CustomerMemoryTab.tsx](src/app/components/CustomerMemoryTab.tsx) |

- **Spaces:** One isolated Geniffy space per customer (`parar_khata_cust_<id>`) so customer histories never mix.
- **Data:** Synthetic Kolkata *para* shop test data only (`test` data seeded in `src/server/store.ts`); supports non-destructive `correct()` updates and **"Forget Customer Memory"** (`client.forgetSpace()`).
- **Built with Geniffy:** Developed using an AI coding agent with Geniffy SDK & MCP workflow practices.

## Impact

- Cuts repeat WhatsApp order drafting down to **under 5 seconds** with remembered brands, pack rules, and delivery timings.
- Eliminates forgotten *baki* balances (flagging half-paid dues like `₹450` immediately on the next order) and missed evening deliveries.
- Removes dependency on one owner's memory so any staff member can run the counter cleanly.

## How it works

![Architecture](docs/architecture.png)

WhatsApp/voice inputs captured in [src/app/](src/app/) flow to the Express API and Banglish/Bengali parser in [src/server/](src/server/). Before any order slip is drafted, [src/memory/geniffyService.ts](src/memory/geniffyService.ts) (the only layer that talks to `geniffy`) calls `mem.briefing()` on that customer's isolated space (`parar_khata_cust_*`). Confirmed orders, partial payments, and promises are saved with `saidAt` dates via `mem.memories.add()`, updated via `mem.memories.correct()` when payments arrive, and erasable per customer via `client.forgetSpace()`.

## Project structure

```text
.
├── README.md                    # this file
├── .env.example                 # every key the app needs, no values
├── .gitignore                   # includes .env
├── docs/
│   ├── slides.pdf               # the Buildathon presentation template, filled in
│   ├── slides.pptx              # editable PowerPoint source
│   ├── architecture.png         # architecture & 4-step Geniffy flow diagram
│   └── brand-assets/            # official Studio1 Buildathon logos & banner
└── src/
    ├── memory/                  # the only code that talks to Geniffy
    ├── app/                     # React UI, pages, and components
    └── server/                  # API routes, ledger store, catalog, and order parser
```

## Run it locally

```bash
git clone https://github.com/uddipta9/parar-khata.git
cd parar-khata
cp .env.example .env    # add GENIFFY_API_KEY and optional GENIFFY_REGION=in
npm install
npm run build
npm start               # serves UI + API on http://localhost:3001
```

For development (hot-reload Vite + Express):
```bash
npm run dev             # UI on http://localhost:5173, API on http://localhost:3001
```

Run automated tests (`6/6` covering parser, partial pay, persistence, `briefing()`, `correct()`, and restraint):
```bash
npm test
```

Never commit `.env`. Keep `GENIFFY_API_KEY` in server code ([src/memory/geniffyService.ts](src/memory/geniffyService.ts)) only.

## Tech stack

| Layer | Choice |
| --- | --- |
| Frontend | React 19, TypeScript, Vite 5, Custom Paper-Ledger CSS, Web Speech API (`bn-IN` / `en-IN`) |
| Backend | Node.js, Express 5, TypeScript, Atomic JSON Ledger Store |
| Parsing & Logic | Custom Banglish / Hinglish / English / Bengali Unicode order & intent parser |
| Memory | Geniffy TypeScript SDK (`geniffy` v0.8.0 — `space`, `memories.add`, `briefing`, `ask`, `correct`, `forgetSpace`) |

## Team

| Name | Role | GitHub |
| --- | --- | --- |
| Uddipta Kumar Nath | Full-Stack & Geniffy Architecture | [@uddipta9](https://github.com/uddipta9) |

## Submission checklist

- [x] The demo shows save, return, retrieve and continue
- [x] Geniffy is used in the core flow, with links to the files above
- [x] The 3-minute video and [docs/slides.pdf](docs/slides.pdf) are linked
- [x] `.env.example` is included and no keys are committed
- [ ] Submit final repo + video on [buildathon.studio1hq.com](https://www.buildathon.studio1hq.com) (and [developer feedback form](https://forms.gle/mLqomeCAViCzQPEN7))

---

<p align="center">Built at <a href="https://www.buildathon.studio1hq.com">Buildathon 2026</a> by Studio1 · Memory by <a href="https://geniffy.com">Geniffy</a></p>
