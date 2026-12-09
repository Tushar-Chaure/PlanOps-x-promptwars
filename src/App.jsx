import { useState } from 'react';
import AgentTimeline from './components/AgentTimeline.jsx';
import ResultsTabs from './components/ResultsTabs.jsx';
import { runPlanOps } from './lib/orchestrator.js';
import { addDaysIso, formatINR, todayIso } from './utils/format.js';

const EVENT_TYPE_OPTIONS = [
  'Community Tech Meetup',
  'Hackathon',
  'Corporate Offsite',
  'College Cultural Fest',
  'Workshop / Seminar',
  'Product Launch',
  'Wedding Reception',
  'Birthday Celebration',
  'Custom',
];

const PRESETS = [
  {
    label: 'Tech Meetup',
    apply: (today) => ({
      eventTypeChoice: 'Community Tech Meetup',
      customEventType: '',
      date: addDaysIso(today, 14),
      today,
      budget: 120000,
      guests: 100,
      location: 'Bengaluru',
      duration_hours: 4,
      preferences: 'Vegetarian high-tea, projector & 2 wireless mics, registration desk, power backup.',
    }),
  },
  {
    label: 'Hackathon',
    apply: (today) => ({
      eventTypeChoice: 'Hackathon',
      customEventType: '',
      date: addDaysIso(today, 21),
      today,
      budget: 350000,
      guests: 220,
      location: 'Pune',
      duration_hours: 24,
      preferences: 'High-speed Wi-Fi, 3 meals + midnight chai/snacks, first-aid desk, judging stage AV.',
    }),
  },
  {
    label: 'Tight Budget',
    apply: (today) => ({
      eventTypeChoice: 'Corporate Offsite',
      customEventType: '',
      date: addDaysIso(today, 10),
      today,
      budget: 25000,
      guests: 80,
      location: 'Mumbai',
      duration_hours: 3,
      preferences: 'Seated dinner, awards ceremony, DJ sound setup.',
    }),
  },
];

export default function App() {
  const initialToday = todayIso();
  const [form, setForm] = useState({
    eventTypeChoice: 'Community Tech Meetup',
    customEventType: '',
    date: addDaysIso(initialToday, 14),
    today: initialToday,
    budget: 120000,
    guests: 100,
    location: 'Bengaluru',
    duration_hours: 4,
    preferences: 'Vegetarian high-tea, projector & 2 wireless mics, registration desk, power backup.',
  });

  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState('');
  const [events, setEvents] = useState([]);
  const [result, setResult] = useState(null);
  const [checkedTasks, setCheckedTasks] = useState({});

  const resolvedEventType =
    form.eventTypeChoice === 'Custom'
      ? form.customEventType.trim()
      : form.eventTypeChoice;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!resolvedEventType) {
      setError('Please specify an event type.');
      return;
    }
    if (!form.today || !form.date) {
      setError('Please provide both today and event date.');
      return;
    }
    if (form.date < form.today) {
      setError('Event date must be on or after today.');
      return;
    }
    const budget = Number(form.budget);
    const guests = Number(form.guests);
    if (!Number.isFinite(budget) || budget <= 0) {
      setError('Budget must be a positive INR amount.');
      return;
    }
    if (!Number.isFinite(guests) || guests <= 0) {
      setError('Guest count must be a positive number.');
      return;
    }

    const requestPayload = {
      event_type: resolvedEventType,
      date: form.date,
      today: form.today,
      budget,
      guests,
    };
    if (form.location.trim()) requestPayload.location = form.location.trim();
    if (form.duration_hours !== '' && Number(form.duration_hours) > 0) {
      requestPayload.duration_hours = Number(form.duration_hours);
    }
    if (form.preferences.trim()) requestPayload.preferences = form.preferences.trim();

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
    } finally {
      setIsRunning(false);
    }
  };

  const handleExportJson = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify({ app: 'PlanOps', ...result }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `planops-${result.request?.date || 'event'}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const toggleTask = (taskId) => {
    setCheckedTasks((prev) => ({ ...prev, [taskId]: !prev[taskId] }));
  };

  return (
    <div className="min-h-screen bg-[#090b10] text-slate-100">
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

          <div className="flex flex-wrap items-center gap-2.5">
            {isRunning && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-300">
                <span className="h-1.5 w-1.5 animate-ping rounded-full bg-cyan-400" />
                Orchestrating...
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
              <button
                type="button"
                onClick={handleExportJson}
                className="rounded-xl border border-slate-700 bg-[#111520] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-violet-500/50 hover:text-white"
              >
                Export JSON
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12">
        {/* Event Form */}
        <aside className="lg:col-span-4">
          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-2xl border border-slate-800/80 bg-[#111520] p-4 shadow-xl shadow-black/20 sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-white">Event Parameters</h2>
              <div className="flex flex-wrap gap-1">
                {PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={isRunning}
                    onClick={() => setForm(preset.apply(todayIso()))}
                    className="rounded-lg border border-slate-700/80 bg-[#0b0e16] px-2 py-1 text-[11px] font-medium text-slate-300 transition hover:border-cyan-500/50 hover:text-cyan-200 disabled:opacity-50"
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
              <label className="mb-1.5 block text-xs font-medium text-slate-300" htmlFor="preferences">
                Preferences &amp; Constraints
              </label>
              <textarea
                id="preferences"
                rows={3}
                value={form.preferences}
                onChange={(e) => setForm({ ...form, preferences: e.target.value })}
                placeholder="Catering, AV, safety, venue constraints..."
                className="w-full rounded-xl border border-slate-700/90 bg-[#0b0e16] px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-violet-500 focus:outline-none"
              />
            </div>

            {/* Error State */}
            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs leading-relaxed text-red-200"
              >
                <span className="font-semibold text-red-300">Error: </span>
                {error}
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

        {/* Right Workspace: Live Timeline + Result Tabs */}
        <div className="space-y-6 lg:col-span-8">
          <AgentTimeline events={events} isRunning={isRunning} />

          <ResultsTabs
            result={result}
            isRunning={isRunning}
            checkedTasks={checkedTasks}
            onToggleTask={toggleTask}
          />
        </div>
      </main>
    </div>
  );
}
