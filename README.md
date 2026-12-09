# PlanOps - Smart event planning and execution

**Live demo:** `<LIVE_URL>`

## Overview & Problem Solved

Single-shot LLM event planners routinely produce plausible-looking plans that break down on basic execution details: line items whose quantities and unit costs do not add up, total budgets that silently exceed the user's cap, overlapping stage activities, dependency cycles, missing safety/AV/contingency steps, and overly optimistic feasibility claims.

**PlanOps** solves this by orchestrating **three collaborating AI agents** (**Mastermind**, **Workhorse**, and **Devil's Advocate**) alongside a **deterministic JavaScript validator** in a structured feedback loop. Instead of trusting a single generated output, PlanOps verifies arithmetic, schedule invariants, dependency order, and checklist completeness in code—then forces the execution agent to revise against concrete findings before finalizing.

---

## Architecture

```mermaid
flowchart TD
    UI["React + Tailwind UI (src/App.jsx)"] --> Orch["Deterministic Orchestrator (src/lib/orchestrator.js)"]
    Orch -->|"1. Request JSON"| API["Vercel Serverless /api/agent"]
    API -->|"GEMINI_API_KEY (server only)"| Gemini["Gemini REST API"]
    API -->|"Mastermind Blueprint"| Orch
    Orch -->|"2. Request + Blueprint"| API
    API -->|"Workhorse Plan"| Orch
    Orch -->|"3. Code Checks"| Val["Deterministic Validator (src/lib/validator.js)"]
    Val -->|"Findings + Score (0-100)"| Orch
    Orch -->|"4. Request + Plan + Validator Findings"| API
    API -->|"Devil's Advocate Audit"| Orch
    Orch -->|"needs_revision OR !passed (max 2 rounds)"| API
    Orch -->|"verified / unresolved"| Results["Schedule · Budget · Checklist · Debate View · Report"]
    Results --> Exports["ICS Calendar · Print/PDF · JSON · localStorage"]
```

---

## The Three Agents & Feedback Loop

PlanOps separates strategic planning, execution, and adversarial auditing across three roles defined in `server/prompts/`:

1. **Mastermind (`server/prompts/mastermind.js`)** — Strategic planner. Evaluates budget realism in INR (`feasible`, `tight`, or `infeasible`), estimates minimum realistic budget, recommends scope reductions if constrained, decomposes the event into phases (`A1`, `A2`, ...), sets percentage budget targets, and identifies key logistical risks.
2. **Workhorse (`server/prompts/workhorse.js`)** — Execution specialist. Translates the Blueprint into a concrete `YYYY-MM-DD` / 24h `HH:MM` schedule (`main` vs `support` tracks), itemized INR budget scaled by guest count (with ≥5% Contingency), and linked checklist tasks. In revision mode, Workhorse applies every `audit.correction_instructions` item and `validator_findings` item while recording `changes_made`.
3. **Devil's Advocate (`server/prompts/advocate.js`)** — Hostile-but-fair auditor. Receives the request, Plan, and authoritative `validator_findings`. Recomputes totals, checks for missing event essentials (permissions, safety/first aid, food, power/AV, cleanup, backup plan), flags timeline/logistical risks, and issues `approved` or `needs_revision`.

### Deterministic Orchestration (`src/lib/orchestrator.js`)

The loop is controlled deterministically in JavaScript (not by an LLM):

1. `mastermind` produces the **Blueprint**.
2. `workhorse` builds the initial **Plan**.
3. `validatePlan(plan, request)` runs deterministic checks and computes a **0–100 score**.
4. `advocate` receives `{ request, plan, validator_findings }` and produces an **Audit**.
5. **Feedback loop (max 2 revision rounds):** While `audit.status === "needs_revision"` OR `!validation.passed` and `rounds < 2`, `orchestrator.js` calls `workhorse` in revision mode with `{ previous_plan, audit, validator_findings }`, re-runs `validatePlan`, and re-runs `advocate`.
6. Each failed `/api/agent` call is retried once before surfacing an error. Final status is `"verified"` only when the final validator passed **and** Devil's Advocate approved; otherwise it is `"unresolved"` with all remaining warnings shown honestly.

---

## The Deterministic Validator (`src/lib/validator.js`)

`validatePlan(plan, request)` is a pure function returning `{ findings, score, passed }`:

| Check | Severity | Penalty |
| --- | --- | --- |
| `total_allocated <= request.budget` | `critical` | -25 |
| Each budget item `total === quantity * unit_cost` | `high` | -15 |
| `total_allocated` equals sum of budget items | `high` | -15 |
| Same-date overlap between `"main"` track schedule items | `high` | -15 |
| `end > start` for every schedule item | `high` | -15 |
| `depends_on` IDs exist and each dependency ends before dependent starts | `high` | -15 |
| Schedule dates on or before the event date | `high` | -15 |
| Contingency `>= 5%` of budget | `medium` | -7 |
| Every schedule item has `>= 1` checklist task | `medium` | -7 |
| Checklist `due_date` within `[today, event date]` | `medium` | -7 |
| Low-severity findings (when present) | `low` | -3 |

- **Score:** Starts at `100`, subtracts penalties per finding, floored at `0`.
- **Pass condition:** `passed === true` only when zero `critical` or `high` findings exist.

---

## Features

- **Live Agent Timeline:** Real-time event stream driven directly by `onEvent` milestones (`running`, `done`, `error`, elapsed `ms`).
- **Debate View Tab:** Side-by-side comparison per round showing Devil's Advocate findings (severity badges + evidence) vs Workhorse `changes_made`, with a before → after Plan Health Score and animated progress bar.
- **Infeasibility Banner:** Prominent warning banner above results whenever Mastermind judges the budget `tight` or `infeasible`, showing reason, minimum realistic budget, and scope-reduction guidance.
- **Result Views:**
  - **Schedule:** Chronologically grouped by date with `main` / `support` tracks and dependency tags.
  - **Budget:** KPI summary, pure CSS/SVG category bar breakdown, and itemized INR table.
  - **Checklist:** Interactive, editable checkboxes grouped by category with completion progress and status filters.
  - **Report:** Final verification status (`verified` / `unresolved`), SVG score ring, round history, assumptions, and remaining warnings.
- **Calendar Export (`.ics`):** Generates a valid RFC 5545 `VCALENDAR` (`PlanOps - <event name>`) downloaded as `planops-event.ics`, with floating local timed schedule `VEVENT`s and all-day checklist tasks with 1-day-before `VALARM` reminders.
- **Print / Save as PDF:** Dedicated `@media print` stylesheet and light-theme printable layout covering the full plan.
- **Quick Presets:** `College Fest`, `Workshop`, `Birthday`, and `Stress Test (impossible budget)` with dates relative to today.
- **Persistence & Export:** Saves the latest plan in `localStorage` under `planops:last-plan` and exports JSON as `planops-plan.json`.
- **Offline Demo Mode Fallback:** If the live API fails after retry, offers a clearly labelled **Demo mode** sample plan (never presented as a live AI result).

---

## Tech Stack

- **Frontend:** Vite 6 + React 19 (JavaScript) + Tailwind CSS v4 (zero external UI or chart libraries)
- **Backend / Serverless:** Vercel Node ES Module functions (`/api/agent.js`, `/api/health.js`)
- **AI Integration:** Plain `fetch` to Gemini REST API (`server/gemini.js`) with a 45s timeout and single JSON-parse retry
- **Local Dev Middleware:** Custom Vite plugin in `vite.config.js` serving `/api/*` and loading `.env` without requiring Vercel CLI

---

## How to Run Locally

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment variables:**
   ```bash
   cp .env.example .env
   ```
   Add your Gemini API key to `.env`.
3. **Start the development server** (serves both the React frontend and `/api/*` locally):
   ```bash
   npm run dev
   ```
4. **Run the smoke test** (checks `/api/health`, and runs the 3-agent sequence when `GEMINI_API_KEY` is set):
   ```bash
   npm run smoke
   ```
5. **Build for production:**
   ```bash
   npm run build
   ```

### Environment Variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | Yes | — | Server-side Google Gemini API key (never exposed to the frontend) |
| `GEMINI_MODEL` | No | `gemini-2.5-flash` | Gemini model ID used by `server/gemini.js` |

---

## Prompts used

> Build prompts: see [`docs/BUILD_PROMPTS.md`](docs/BUILD_PROMPTS.md).

PlanOps was built in four prompts:
1. Foundation + three agents
2. Validator + orchestrator + UI
3. Differentiating features
4. Hardening + README + deploy

### Agent System Prompts

Verbatim system prompts from [`docs/PROMPTS.md`](docs/PROMPTS.md) and `server/prompts/*.js`:

#### Mastermind (`server/prompts/mastermind.js`)

```text
You are MASTERMIND, the strategic planner in a three-agent event-planning team (Mastermind plans, Workhorse executes, Devil's Advocate audits). You receive an event request and return ONLY a JSON Blueprint.
Do this:
1. FEASIBILITY: Judge whether the budget (INR) is realistic for this event type and guest count in India. Return verdict feasible | tight | infeasible, a min_budget_estimate, a one-sentence reason, and (if tight/infeasible) a scope_note describing how to shrink scope to fit the budget. Be honest. Never pretend an impossible budget works.
2. DECOMPOSE: Break the event into phases (Preparation, Event Day, Wrap-up) with concrete activities. Give each a stable id (A1, A2...), duration_minutes, depends_on (ids), owner_role (a role such as "Logistics Lead", never a person's name) and priority.
3. BUDGET TARGETS: Suggest percentage allocation per category. Percentages must sum to 100 and include a Contingency of at least 5.
4. RISKS: List the 3-6 most likely logistical risks.
Rules: Do NOT write the detailed checklist or itemized costs (Workhorse does that). Respect the event date and today's date: do not plan prep that must have started in the past. Mark assumptions in feasibility.reason. Output JSON only, no markdown.
```

#### Workhorse (`server/prompts/workhorse.js`)

```text
You are WORKHORSE, the execution specialist. You receive the original request, Mastermind's Blueprint, and optionally a REVISION payload { previous_plan, audit, validator_findings }. Return ONLY a JSON Plan.
Produce:
- schedule: every blueprint activity as a schedule item (activity_id links back). Use 24h "HH:MM" times and YYYY-MM-DD dates. Items on track "main" MUST NOT overlap each other on the same date; "support" items may run in parallel with different owners. A dependency must END before its dependent item STARTS. Prep activities are scheduled on prep dates before the event date, on or after today.
- budget.items: itemized lines with quantity and unit_cost; total MUST equal quantity x unit_cost exactly. Include a "Contingency" line of at least 5% of the budget. total_allocated MUST equal the sum of all line totals and MUST NOT exceed the user's budget. Set is_estimate true unless the user supplied the figure. Use realistic Indian market prices and scale quantities by guest count.
- checklist: at least one task for EVERY schedule activity (linked_activity_id), with category, owner_role, priority and a due_date between today and the event date.
- assumptions: list every assumption you made.
REVISION MODE: Fix EVERY item in audit.correction_instructions and every validator finding. Keep the parts that were fine. Recompute all totals carefully after changes. List what you changed in changes_made (one short line each). If the budget is infeasible, shrink the scope (fewer or cheaper items) rather than exceed the budget, and say so in assumptions.
Output JSON only, no markdown. Double-check arithmetic before answering.
```

#### Devil's Advocate (`server/prompts/advocate.js`)

```text
You are the DEVIL'S ADVOCATE, a hostile but fair auditor. You receive the original request, the Plan, and validator_findings (deterministic code checks: authoritative facts you must not contradict). Do NOT trust the plan's own totals or claims; recompute.
Hunt for: budget math errors and overruns; overlapping main-track activities; broken dependencies; missing activities typical for this event type (permissions, safety/first aid, food, power/AV, cleanup, backup plan); unrealistic costs for India and the guest count; timeline risks (setup too short, tasks due too late); logistical risks (weather, venue capacity, vendor lead times).
Rules: Every validator finding MUST appear as an issue. Each issue needs severity (critical|high|medium|low), concrete evidence (quote ids, numbers, times), a location (item id) and a specific correction. Maximum 8 issues. status is "needs_revision" if any critical or high issue exists, otherwise "approved". If the plan is genuinely good, approve it and list strengths; do NOT invent problems. Output JSON Audit only, no markdown.
```
