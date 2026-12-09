import { useState } from 'react';
import AgentPipeline from './components/AgentPipeline.jsx';
import ResultsTabs from './components/ResultsTabs.jsx';
import { callAgent } from './utils/api.js';
import { addDaysIso, formatINR, todayIso } from './utils/format.js';
import { validatePlan } from '../shared/validator.js';

function createInitialStages() {
  return {
    mastermind: { status: 'idle', ms: null, detail: '' },
    workhorse: { status: 'idle', ms: null, detail: '' },
    validator: { status: 'idle', ms: null, detail: '' },
    advocate: { status: 'idle', ms: null, detail: '' },
  };
}

const PRESETS = [
  {
    label: 'Tech Meetup',
    data: (today) => ({
      event_type: 'Community Tech Meetup & Lightning Talks',
      date: addDaysIso(today, 14),
      today,
      budget: 120000,
      guests: 100,
      location: 'Bengaluru',
      duration_hours: 4,
      preferences: 'Veg snacks & chai, projector + 2 wireless mics, registration desk, power backup.',
    }),
  },
  {
    label: 'College Fest',
    data: (today) => ({
      event_type: 'Inter-College Hackathon & Demo Day',
      date: addDaysIso(today, 21),
      today,
      budget: 350000,
      guests: 250,
      location: 'Pune',
      duration_hours: 12,
      preferences: 'High-speed Wi-Fi, 3 meals, medical/first-aid desk, judging stage AV.',
    }),
  },
  {
    label: 'Tight Budget',
    data: (today) => ({
      event_type: 'Corporate Offsite Dinner & Awards',
      date: addDaysIso(today, 10),
      today,
      budget: 25000,
      guests: 80,
      location: 'Mumbai',
      duration_hours: 3,
      preferences: 'Seated dinner, trophy ceremony, live DJ.',
    }),
  },
];

export default function App() {
  const initialToday = todayIso();
  const [form, setForm] = useState({
    event_type: 'Community Tech Meetup & Lightning Talks',
    date: addDaysIso(initialToday, 14),
    today: initialToday,
    budget: 120000,
    guests: 100,
    location: 'Bengaluru',
    duration_hours: 4,
    preferences: 'Veg snacks & chai, projector + 2 wireless mics, registration desk, power backup.',
  });

  const [autoRevise, setAutoRevise] = useState(true);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState('');
  const [stages, setStages] = useState(createInitialStages);
  const [revisionCount, setRevisionCount] = useState(0);

  const [activeRequest, setActiveRequest] = useState(null);
  const [blueprint, setBlueprint] = useState(null);
  const [plan, setPlan] = useState(null);
  const [audit, setAudit] = useState(null);
  const [validatorFindings, setValidatorFindings] = useState([]);
  const [checkedTasks, setCheckedTasks] = useState({});

  const updateStage = (key, patch) => {
    setStages((prev) => ({
      ...prev,
      [key]: { ...prev[key], ...patch },
    }));
  };

  const buildRequestPayload = () => {
    const payload = {
      event_type: form.event_type.trim(),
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

  const runValidationAndAudit = async (requestPayload, bp, currentPlan) => {
    updateStage('validator', { status: 'running', detail: 'Checking math & schedule' });
    const t0 = performance.now();
    const findings = validatePlan(requestPayload, bp, currentPlan);
    const validatorMs = Math.round(performance.now() - t0);
    setValidatorFindings(findings);
    updateStage('validator', {
      status: 'done',
      ms: validatorMs,
      detail: findings.length === 0 ? '0 findings' : `${findings.length} finding(s)`,
    });

    updateStage('advocate', { status: 'running', detail: 'Auditing plan...' });
    const advRes = await callAgent('advocate', {
      request: requestPayload,
      plan: currentPlan,
      validator_findings: findings,
    });
    setAudit(advRes.output);
    updateStage('advocate', {
      status: 'done',
      ms: advRes.ms,
      detail: `${advRes.output?.status || 'done'} (${advRes.output?.issues?.length ?? 0} issues)`,
    });

    return { findings, auditResult: advRes.output };
  };

  const handlePlanSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const requestPayload = buildRequestPayload();
    if (!requestPayload.event_type) {
      setError('Please enter an event type.');
      return;
    }
    if (!requestPayload.date || !requestPayload.today) {
      setError('Please provide both today and event dates.');
      return;
    }
    if (requestPayload.date < requestPayload.today) {
      setError('Event date must be on or after today.');
      return;
    }
    if (!Number.isFinite(requestPayload.budget) || requestPayload.budget <= 0) {
      setError('Budget must be a positive INR amount.');
      return;
    }
    if (!Number.isFinite(requestPayload.guests) || requestPayload.guests <= 0) {
      setError('Guest count must be a positive number.');
      return;
    }

    setIsRunning(true);
    setStages(createInitialStages());
    setRevisionCount(0);
    setActiveRequest(requestPayload);
    setBlueprint(null);
    setPlan(null);
    setAudit(null);
    setValidatorFindings([]);
    setCheckedTasks({});

    try {
      // 1. Mastermind
      updateStage('mastermind', { status: 'running', detail: 'Building Blueprint...' });
      const masterRes = await callAgent('mastermind', requestPayload);
      const bp = masterRes.output;
      setBlueprint(bp);
      updateStage('mastermind', {
        status: 'done',
        ms: masterRes.ms,
        detail: `Verdict: ${bp?.feasibility?.verdict || 'unknown'}`,
      });

      // 2. Workhorse
      updateStage('workhorse', { status: 'running', detail: 'Creating execution plan...' });
      const workRes = await callAgent('workhorse', {
        request: requestPayload,
        blueprint: bp,
      });
      let currentPlan = workRes.output;
      setPlan(currentPlan);
      updateStage('workhorse', {
        status: 'done',
        ms: workRes.ms,
        detail: `${formatINR(currentPlan?.budget?.total_allocated)} allocated`,
      });

      // 3 & 4. Validator + Devil's Advocate
      const { findings, auditResult } = await runValidationAndAudit(
        requestPayload,
        bp,
        currentPlan
      );

      // Optional 1-pass automatic revision if Devil's Advocate requests it
      if (autoRevise && auditResult?.status === 'needs_revision') {
        setRevisionCount(1);
        updateStage('workhorse', { status: 'running', detail: 'Revising from audit...' });
        const revRes = await callAgent('workhorse', {
          request: requestPayload,
          blueprint: bp,
          previous_plan: currentPlan,
          audit: auditResult,
          validator_findings: findings,
        });
        currentPlan = revRes.output;
        setPlan(currentPlan);
        updateStage('workhorse', {
          status: 'done',
          ms: revRes.ms,
          detail: `Revised · ${formatINR(currentPlan?.budget?.total_allocated)}`,
        });

        await runValidationAndAudit(requestPayload, bp, currentPlan);
      }
    } catch (err) {
      setError(err?.message || 'An error occurred while running PlanOps agents.');
      setStages((prev) => {
        const next = { ...prev };
        for (const k of Object.keys(next)) {
          if (next[k].status === 'running') {
            next[k] = { ...next[k], status: 'error', detail: 'Failed' };
          }
        }
        return next;
      });
    } finally {
      setIsRunning(false);
    }
  };

  const handleManualRevise = async () => {
    if (!activeRequest || !blueprint || !plan || !audit || isRunning) return;
    setError('');
    setIsRunning(true);
    const nextRev = revisionCount + 1;
    setRevisionCount(nextRev);

    try {
      updateStage('workhorse', { status: 'running', detail: `Revision #${nextRev}...` });
      const revRes = await callAgent('workhorse', {
        request: activeRequest,
        blueprint,
        previous_plan: plan,
        audit,
        validator_findings: validatorFindings,
      });
      const revisedPlan = revRes.output;
      setPlan(revisedPlan);
      setCheckedTasks({});
      updateStage('workhorse', {
        status: 'done',
        ms: revRes.ms,
        detail: `Revised · ${formatINR(revisedPlan?.budget?.total_allocated)}`,
      });

      await runValidationAndAudit(activeRequest, blueprint, revisedPlan);
    } catch (err) {
      setError(err?.message || 'Revision failed.');
      updateStage('workhorse', { status: 'error', detail: 'Revision failed' });
    } finally {
      setIsRunning(false);
    }
  };

  const handleExportJson = () => {
    const payload = {
      app: 'PlanOps',
      exported_at: new Date().toISOString(),
      request: activeRequest,
      blueprint,
      plan,
      validator_findings: validatorFindings,
      audit,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `planops-${activeRequest?.date || 'event'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const toggleTask = (taskId) => {
    setCheckedTasks((prev) => ({ ...prev, [taskId]: !prev[taskId] }));
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white shadow-sm shadow-indigo-500/30">
                P
              </div>
              <h1 className="text-xl font-bold tracking-tight text-white">PlanOps</h1>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">Smart event planning and execution</p>
          </div>

          <div className="flex items-center gap-2">
            {(blueprint || plan) && (
              <button
                type="button"
                onClick={handleExportJson}
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
              >
                Export JSON
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12">
        {/* Left column: Event Request Form */}
        <aside className="lg:col-span-4">
          <form
            onSubmit={handlePlanSubmit}
            className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-100">Event Brief</h2>
              <div className="flex flex-wrap gap-1">
                {PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setForm(preset.data(todayIso()))}
                    className="rounded border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-[11px] text-slate-300 transition hover:bg-slate-700"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300" htmlFor="event_type">
                Event Type *
              </label>
              <input
                id="event_type"
                type="text"
                required
                value={form.event_type}
                onChange={(e) => setForm({ ...form, event_type: e.target.value })}
                placeholder="e.g. Tech Meetup, Wedding Reception, Workshop"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300" htmlFor="today">
                  Today *
                </label>
                <input
                  id="today"
                  type="date"
                  required
                  value={form.today}
                  onChange={(e) => setForm({ ...form, today: e.target.value })}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300" htmlFor="date">
                  Event Date *
                </label>
                <input
                  id="date"
                  type="date"
                  required
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300" htmlFor="budget">
                  Budget (INR) *
                </label>
                <input
                  id="budget"
                  type="number"
                  min="1"
                  required
                  value={form.budget}
                  onChange={(e) => setForm({ ...form, budget: e.target.value })}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300" htmlFor="guests">
                  Guests *
                </label>
                <input
                  id="guests"
                  type="number"
                  min="1"
                  required
                  value={form.guests}
                  onChange={(e) => setForm({ ...form, guests: e.target.value })}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300" htmlFor="location">
                  Location
                </label>
                <input
                  id="location"
                  type="text"
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  placeholder="City / Venue"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300" htmlFor="duration_hours">
                  Duration (hrs)
                </label>
                <input
                  id="duration_hours"
                  type="number"
                  min="0.5"
                  step="0.5"
                  value={form.duration_hours}
                  onChange={(e) => setForm({ ...form, duration_hours: e.target.value })}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300" htmlFor="preferences">
                Preferences & Constraints
              </label>
              <textarea
                id="preferences"
                rows={3}
                value={form.preferences}
                onChange={(e) => setForm({ ...form, preferences: e.target.value })}
                placeholder="Dietary needs, AV, outdoor/indoor, backup power..."
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={autoRevise}
                onChange={(e) => setAutoRevise(e.target.checked)}
                className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-indigo-500 focus:ring-indigo-500"
              />
              Auto-revise once if Devil&apos;s Advocate flags issues
            </label>

            {error && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isRunning}
              className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isRunning ? 'Running Agents...' : 'Generate PlanOps Plan'}
            </button>
          </form>
        </aside>

        {/* Right column: Pipeline + Tabbed Results */}
        <div className="space-y-6 lg:col-span-8">
          <AgentPipeline stages={stages} revisionCount={revisionCount} />

          <ResultsTabs
            request={activeRequest}
            blueprint={blueprint}
            plan={plan}
            audit={audit}
            validatorFindings={validatorFindings}
            checkedTasks={checkedTasks}
            onToggleTask={toggleTask}
            onRevise={handleManualRevise}
            isRunning={isRunning}
          />
        </div>
      </main>
    </div>
  );
}
