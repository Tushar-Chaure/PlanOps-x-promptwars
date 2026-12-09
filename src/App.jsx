import { useEffect, useRef, useState } from 'react';
import AgentTimeline from './components/AgentTimeline.jsx';
import PrintablePlan from './components/PrintablePlan.jsx';
import ResultsTabs from './components/ResultsTabs.jsx';
import { buildDemoResult } from './lib/demoPlan.js';
import { generatePlanIcs } from './lib/ics.js';
import { runPlanOps } from './lib/orchestrator.js';
import { addDaysIso, formatINR, todayIso } from './utils/format.js';

const STORAGE_KEY = 'planops:last-plan';
const MAX_GUESTS = 100_000;
const MAX_PREFERENCES_LEN = 2000;
const MAX_LOCATION_LEN = 200;

function isValidIsoCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

const EVENT_TYPE_OPTIONS = [
  'College Cultural Fest',
  'Workshop / Seminar',
  'Birthday Celebration',
  'Community Tech Meetup',
  'Hackathon',
  'Corporate Offsite',
  'Product Launch',
  'Wedding Reception',
  'Custom',
];

const PRESETS = [
  {
    label: 'College Fest',
    apply: (today) => ({
      eventTypeChoice: 'College Cultural Fest',
      customEventType: '',
      date: addDaysIso(today, 21),
      today,
      budget: 450000,
      guests: 400,
      location: 'Pune',
      duration_hours: 10,
      preferences:
        'Main stage sound & lighting, 12 food/activity stalls, green rooms, campus security & first-aid desk.',
    }),
  },
  {
    label: 'Workshop',
    apply: (today) => ({
      eventTypeChoice: 'Workshop / Seminar',
      customEventType: '',
      date: addDaysIso(today, 10),
      today,
      budget: 65000,
      guests: 50,
      location: 'Bengaluru',
      duration_hours: 6,
      preferences:
        'Classroom seating with power strips, projector, high-speed Wi-Fi, working lunch and evening chai.',
    }),
  },
  {
    label: 'Birthday',
    apply: (today) => ({
      eventTypeChoice: 'Birthday Celebration',
      customEventType: '',
      date: addDaysIso(today, 12),
      today,
      budget: 85000,
      guests: 60,
      location: 'Mumbai',
      duration_hours: 4,
      preferences:
        'Indoor banquet hall, themed balloon decor, custom 3kg cake, veg buffet dinner, background music.',
    }),
  },
  {
    label: 'Stress Test (impossible budget)',
    apply: (today) => ({
      eventTypeChoice: 'Wedding Reception',
      customEventType: '',
      date: addDaysIso(today, 7),
      today,
      budget: 5000,
      guests: 500,
      location: 'Delhi',
      duration_hours: 6,
      preferences:
        '5-star banquet dinner for 500 guests, live band, floral mandap decor, and valet parking.',
    }),
  },
];

function loadSavedPlan() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.result) {
      return parsed;
    }
  } catch {
    // Ignore storage read/parse errors
  }
  return null;
}

function savePlanToStorage(payload) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota / private browsing errors
  }
}

function triggerDownload(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function InfeasibilityBanner({ feasibility, userBudget }) {
  const verdict = String(feasibility?.verdict || '').toLowerCase();
  if (verdict !== 'tight' && verdict !== 'infeasible') {
    return null;
  }

  const isInfeasible = verdict === 'infeasible';
  return (
    <div
      role="status"
      className={`rounded-2xl border p-4 shadow-lg ${
        isInfeasible
          ? 'border-red-500/50 bg-red-500/10 text-red-100'
          : 'border-amber-500/50 bg-amber-500/10 text-amber-100'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${
              isInfeasible
                ? 'border-red-500/50 bg-red-500/20 text-red-200'
                : 'border-amber-500/50 bg-amber-500/20 text-amber-200'
            }`}
          >
            Mastermind Verdict: {verdict}
          </span>
          <span className="text-xs font-semibold">
            {isInfeasible ? 'Budget cannot support full scope' : 'Budget is tightly constrained'}
          </span>
        </div>
        <div className="text-xs font-medium">
          Minimum realistic budget:{' '}
          <span className="font-bold text-white">
            {formatINR(feasibility.min_budget_estimate)}
          </span>{' '}
          <span className="opacity-75">(yours: {formatINR(userBudget)})</span>
        </div>
      </div>

      {feasibility.reason && (
        <p className="mt-2 text-xs leading-relaxed opacity-95">{feasibility.reason}</p>
      )}
      {feasibility.scope_note && (
        <p className="mt-2 rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-xs">
          <span className="font-semibold">Recommended scope reduction: </span>
          {feasibility.scope_note}
        </p>
      )}
    </div>
  );
}

export default function App() {
  const initialToday = todayIso();
  const [savedInit] = useState(() => loadSavedPlan());

  const [form, setForm] = useState(() => ({
    eventTypeChoice: 'Workshop / Seminar',
    customEventType: '',
    date: addDaysIso(initialToday, 10),
    today: initialToday,
    budget: 65000,
    guests: 50,
    location: 'Bengaluru',
    duration_hours: 6,
    preferences:
      'Classroom seating with power strips, projector, high-speed Wi-Fi, working lunch and evening chai.',
  }));

  const runningRef = useRef(false);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState('');
  const [apiFailedTwice, setApiFailedTwice] = useState(false);
  const [events, setEvents] = useState(() => savedInit?.events || []);
  const [result, setResult] = useState(() => savedInit?.result || null);
  const [checkedTasks, setCheckedTasks] = useState(() => savedInit?.checkedTasks || {});

  useEffect(() => {
    if (result) {
      savePlanToStorage({ result, events, checkedTasks });
    }
  }, [result, events, checkedTasks]);

  const resolvedEventType =
    form.eventTypeChoice === 'Custom'
      ? form.customEventType.trim()
      : form.eventTypeChoice;

  const buildRequestPayload = () => {
    const payload = {
      event_type: resolvedEventType,
      date: form.date,
      today: form.today,
      budget: Number(form.budget),
      guests: Number(form.guests),
    };
    if (form.location.trim()) payload.location = form.location.trim();
    if (form.duration_hours !== '' && Number(form.duration_hours) > 0) {
      payload.duration_hours = Number(form.duration_hours);
    }
    if (form.preferences.trim()) payload.preferences = form.preferences.trim();
    return payload;
  };

  const validateFormInputs = () => {
    if (!resolvedEventType) {
      return 'Please choose or enter an event type.';
    }
    if (resolvedEventType.length > 200) {
      return 'Event type must be 200 characters or fewer.';
    }
    if (!isValidIsoCalendarDate(form.today) || !isValidIsoCalendarDate(form.date)) {
      return 'Please enter valid dates in YYYY-MM-DD format.';
    }
    if (form.date < form.today) {
      return 'Event date cannot be in the past (must be on or after today).';
    }
    const budget = Number(form.budget);
    if (form.budget === '' || !Number.isFinite(budget) || budget <= 0) {
      return 'Budget must be a positive INR amount greater than ₹0.';
    }
    const guests = Number(form.guests);
    if (form.guests === '' || !Number.isFinite(guests) || !Number.isInteger(guests) || guests < 1) {
      return 'Guest count must be a whole number of at least 1.';
    }
    if (guests > MAX_GUESTS) {
      return `Guest count is too large (${guests.toLocaleString('en-IN')}). Maximum supported is ${MAX_GUESTS.toLocaleString('en-IN')} guests.`;
    }
    if (form.location.trim().length > MAX_LOCATION_LEN) {
      return `Location must be ${MAX_LOCATION_LEN} characters or fewer.`;
    }
    if (form.duration_hours !== '') {
      const dur = Number(form.duration_hours);
      if (!Number.isFinite(dur) || dur <= 0 || dur > 720) {
        return 'Duration must be a positive number up to 720 hours (leave blank if unsure).';
      }
    }
    if (form.preferences.length > MAX_PREFERENCES_LEN) {
      return `Preferences text is too long (${form.preferences.length.toLocaleString('en-IN')} / ${MAX_PREFERENCES_LEN.toLocaleString('en-IN')} characters). Please shorten it.`;
    }
    return '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (runningRef.current || isRunning) return;

    setError('');
    setApiFailedTwice(false);

    const validationError = validateFormInputs();
    if (validationError) {
      setError(validationError);
      return;
    }

    const requestPayload = buildRequestPayload();
    runningRef.current = true;
    setIsRunning(true);
    setEvents([]);
    setResult(null);
    setCheckedTasks({});

    try {
      const output = await runPlanOps(requestPayload, (evt) => {
        setEvents((prev) => [...prev, evt]);
      });
      setResult(output);
    } catch (err) {
      setError(err?.message || 'PlanOps orchestration failed.');
      setApiFailedTwice(true);
    } finally {
      runningRef.current = false;
      setIsRunning(false);
    }
  };

  const handleLoadDemoMode = () => {
    const demo = buildDemoResult(buildRequestPayload());
    setError('');
    setApiFailedTwice(false);
    setEvents([]);
    setCheckedTasks({});
    setResult(demo);
  };

  const handleDownloadJson = () => {
    if (!result) return;
    triggerDownload(
      JSON.stringify({ app: 'PlanOps', ...result }, null, 2),
      'planops-plan.json',
      'application/json'
    );
  };

  const handleDownloadIcs = () => {
    if (!result) return;
    const icsContent = generatePlanIcs(result.plan, result.request);
    triggerDownload(icsContent, 'planops-event.ics', 'text/calendar;charset=utf-8');
  };

  const handlePrint = () => {
    window.print();
  };

  const toggleTask = (taskId) => {
    setCheckedTasks((prev) => ({ ...prev, [taskId]: !prev[taskId] }));
  };

  return (
    <div className="min-h-screen bg-[#090b10] text-slate-100">
      {/* Interactive Dark SaaS Interface (hidden during print) */}
      <div className="print:hidden">
        {/* Top Header */}
        <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-[#090b10]/90 backdrop-blur-md">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-cyan-500 text-sm font-bold text-white shadow-lg shadow-violet-500/25">
                P
              </div>
              <div>
                <h1 className="text-lg font-bold tracking-tight text-white">PlanOps</h1>
                <p className="text-xs text-slate-400">Smart event planning and execution</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isRunning && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-300">
                  <span className="h-1.5 w-1.5 animate-ping rounded-full bg-cyan-400" />
                  Orchestrating...
                </span>
              )}
              {!isRunning && result?.isDemo && (
                <span className="inline-flex items-center rounded-full border border-amber-500/50 bg-amber-500/20 px-3 py-1 text-xs font-bold uppercase text-amber-200">
                  Demo mode (Sample)
                </span>
              )}
              {!isRunning && result && (
                <span
                  className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold uppercase ${
                    result.status === 'verified'
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                  }`}
                >
                  {result.status} · {result.validation.score}/100
                </span>
              )}
              {result && (
                <>
                  <button
                    type="button"
                    onClick={handleDownloadIcs}
                    className="rounded-xl border border-slate-700 bg-[#111520] px-3 py-1.5 text-xs font-medium text-cyan-300 transition hover:border-cyan-500/50 hover:text-cyan-200"
                  >
                    Download .ics
                  </button>
                  <button
                    type="button"
                    onClick={handlePrint}
                    className="rounded-xl border border-slate-700 bg-[#111520] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-violet-500/50 hover:text-white"
                  >
                    Print / Save as PDF
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadJson}
                    className="rounded-xl border border-slate-700 bg-[#111520] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-violet-500/50 hover:text-white"
                  >
                    Download JSON
                  </button>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12">
          {/* Event Form */}
          <aside className="lg:col-span-4">
            <form
              noValidate
              onSubmit={handleSubmit}
              className="space-y-4 rounded-2xl border border-slate-800/80 bg-[#111520] p-4 shadow-xl shadow-black/20 sm:p-5"
            >
              <div className="space-y-2">
                <h2 className="text-sm font-semibold text-white">Event Parameters</h2>
                <div className="flex flex-wrap gap-1.5">
                  {PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      disabled={isRunning}
                      onClick={() => setForm(preset.apply(todayIso()))}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition disabled:opacity-50 ${
                        preset.label.includes('Stress Test')
                          ? 'border-red-500/35 bg-red-500/10 text-red-200 hover:border-red-400/60'
                          : 'border-slate-700/80 bg-[#0b0e16] text-slate-300 hover:border-cyan-500/50 hover:text-cyan-200'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Event Type Dropdown + Custom */}
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300" htmlFor="eventTypeChoice">
                  Event Type *
                </label>
                <select
                  id="eventTypeChoice"
                  value={form.eventTypeChoice}
                  onChange={(e) => setForm({ ...form, eventTypeChoice: e.target.value })}
                  className="w-full rounded-xl border border-slate-700/90 bg-[#0b0e16] px-3 py-2 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
                >
                  {EVENT_TYPE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt === 'Custom' ? 'Custom event type...' : opt}
                    </option>
                  ))}
                </select>

                {form.eventTypeChoice === 'Custom' && (
                  <input
                    type="text"
                    required
                    value={form.customEventType}
                    onChange={(e) => setForm({ ...form, customEventType: e.target.value })}
                    placeholder="Enter custom event type"
                    className="mt-2 w-full rounded-xl border border-slate-700/90 bg-[#0b0e16] px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-violet-500 focus:outline-none"
                  />
                )}
              </div>

              {/* Dates */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300" htmlFor="today">
                    Today *
                  </label>
                  <input
                    id="today"
                    type="date"
                    required
                    value={form.today}
                    onChange={(e) => setForm({ ...form, today: e.target.value })}
                    className="w-full rounded-xl border border-slate-700/90 bg-[#0b0e16] px-3 py-2 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300" htmlFor="date">
                    Event Date *
                  </label>
                  <input
                    id="date"
                    type="date"
                    required
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    className="w-full rounded-xl border border-slate-700/90 bg-[#0b0e16] px-3 py-2 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Budget & Guests */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-300" htmlFor="budget">
                      Budget (INR) *
                    </label>
                    <span className="text-[11px] font-medium text-cyan-300">
                      {formatINR(form.budget)}
                    </span>
                  </div>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">
                      ₹
                    </span>
                    <input
                      id="budget"
                      type="number"
                      min="1"
                      required
                      value={form.budget}
                      onChange={(e) => setForm({ ...form, budget: e.target.value })}
                      className="w-full rounded-xl border border-slate-700/90 bg-[#0b0e16] py-2 pl-7 pr-3 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300" htmlFor="guests">
                    Guests *
                  </label>
                  <input
                    id="guests"
                    type="number"
                    min="1"
                    required
                    value={form.guests}
                    onChange={(e) => setForm({ ...form, guests: e.target.value })}
                    className="w-full rounded-xl border border-slate-700/90 bg-[#0b0e16] px-3 py-2 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Location & Duration */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300" htmlFor="location">
                    Location
                  </label>
                  <input
                    id="location"
                    type="text"
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                    placeholder="City / Venue"
                    className="w-full rounded-xl border border-slate-700/90 bg-[#0b0e16] px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-violet-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300" htmlFor="duration_hours">
                    Duration (hours)
                  </label>
                  <input
                    id="duration_hours"
                    type="number"
                    min="0.5"
                    step="0.5"
                    value={form.duration_hours}
                    onChange={(e) => setForm({ ...form, duration_hours: e.target.value })}
                    className="w-full rounded-xl border border-slate-700/90 bg-[#0b0e16] px-3 py-2 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Preferences */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-300" htmlFor="preferences">
                    Preferences &amp; Constraints <span className="text-slate-500">(optional)</span>
                  </label>
                  <span
                    className={`text-[11px] font-mono ${
                      form.preferences.length > MAX_PREFERENCES_LEN
                        ? 'font-semibold text-red-400'
                        : 'text-slate-500'
                    }`}
                  >
                    {form.preferences.length} / {MAX_PREFERENCES_LEN}
                  </span>
                </div>
                <textarea
                  id="preferences"
                  rows={3}
                  value={form.preferences}
                  onChange={(e) => setForm({ ...form, preferences: e.target.value })}
                  placeholder="Catering, AV, safety, venue constraints..."
                  className="w-full rounded-xl border border-slate-700/90 bg-[#0b0e16] px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-violet-500 focus:outline-none"
                />
              </div>

              {/* Error State + Demo Mode Fallback */}
              {error && (
                <div
                  role="alert"
                  className="space-y-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs leading-relaxed text-red-200"
                >
                  <div>
                    <span className="font-semibold text-red-300">Error: </span>
                    {error}
                  </div>
                  {apiFailedTwice && (
                    <div className="border-t border-red-500/25 pt-2.5">
                      <p className="mb-2 text-[11px] text-slate-300">
                        Live API failed after retry. You can explore the UI using a clearly labelled sample plan:
                      </p>
                      <button
                        type="button"
                        onClick={handleLoadDemoMode}
                        className="w-full rounded-lg border border-amber-500/50 bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/30"
                      >
                        Load Demo mode (bundled sample plan)
                      </button>
                    </div>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={isRunning}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-600/20 transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isRunning && (
                  <svg
                    className="h-4 w-4 animate-spin text-white"
                    viewBox="0 0 24 24"
                    fill="none"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                    />
                  </svg>
                )}
                <span>{isRunning ? 'Running PlanOps Agents...' : 'Generate Event Plan'}</span>
              </button>
            </form>
          </aside>

          {/* Right Workspace: Live Timeline, Banners & Result Tabs */}
          <div className="space-y-5 lg:col-span-8">
            <AgentTimeline events={events} isRunning={isRunning} />

            {result?.isDemo && (
              <div
                role="note"
                className="rounded-2xl border border-amber-500/50 bg-amber-500/10 px-4 py-3 text-xs text-amber-100"
              >
                <span className="mr-2 inline-block rounded bg-amber-500/25 px-2 py-0.5 font-bold uppercase text-amber-200">
                  Demo mode
                </span>
                Showing a bundled offline sample plan because the live API failed. This is not a live AI output.
              </div>
            )}

            <InfeasibilityBanner
              feasibility={result?.blueprint?.feasibility}
              userBudget={result?.request?.budget}
            />

            <ResultsTabs
              result={result}
              isRunning={isRunning}
              checkedTasks={checkedTasks}
              onToggleTask={toggleTask}
            />
          </div>
        </main>
      </div>

      {/* Light-theme Print / Save as PDF layout */}
      <PrintablePlan result={result} checkedTasks={checkedTasks} />
    </div>
  );
}
