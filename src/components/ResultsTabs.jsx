import { useMemo, useState } from 'react';
import { formatINR } from '../utils/format.js';

const SEVERITY_STYLES = {
  critical: 'border-red-500/40 bg-red-500/15 text-red-300',
  high: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  medium: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300',
  low: 'border-slate-700 bg-slate-800/80 text-slate-300',
};

const VERDICT_STYLES = {
  feasible: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  tight: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  infeasible: 'border-red-500/40 bg-red-500/15 text-red-300',
};

const BAR_COLORS = [
  'bg-violet-500',
  'bg-cyan-500',
  'bg-emerald-500',
  'bg-amber-500',
  'bg-indigo-400',
  'bg-teal-400',
];

function ScheduleTab({ plan }) {
  const grouped = useMemo(() => {
    const items = Array.isArray(plan?.schedule) ? [...plan.schedule] : [];
    items.sort((a, b) => {
      const dateCmp = String(a.date || '').localeCompare(String(b.date || ''));
      if (dateCmp !== 0) return dateCmp;
      return String(a.start || '').localeCompare(String(b.start || ''));
    });

    const map = new Map();
    for (const item of items) {
      const key = item.date || 'Unscheduled';
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(item);
    }
    return Array.from(map.entries());
  }, [plan]);

  if (!grouped.length) {
    return <p className="text-sm text-slate-400">No schedule items generated.</p>;
  }

  return (
    <div className="space-y-5">
      {grouped.map(([date, items]) => (
        <div
          key={date}
          className="rounded-xl border border-slate-800/90 bg-[#0b0e16] p-4"
        >
          <div className="mb-3 flex items-center justify-between border-b border-slate-800 pb-2.5">
            <h3 className="text-sm font-semibold text-slate-100">{date}</h3>
            <span className="rounded-full bg-slate-800/90 px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
              {items.length} activity(ies)
            </span>
          </div>

          <div className="space-y-2.5">
            {items.map((item, idx) => (
              <div
                key={`${item.id}-${idx}`}
                className="flex flex-col gap-2 rounded-xl border border-slate-800/80 bg-[#111520] p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-cyan-300">
                      {item.start} – {item.end}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        item.track === 'main'
                          ? 'bg-violet-500/20 text-violet-300'
                          : 'bg-cyan-500/15 text-cyan-300'
                      }`}
                    >
                      {item.track || 'main'}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">
                      {item.id}
                      {item.activity_id ? ` · ${item.activity_id}` : ''}
                    </span>
                  </div>
                  <div className="text-sm font-medium text-slate-100">{item.title}</div>
                  {item.notes && (
                    <p className="text-xs leading-relaxed text-slate-400">{item.notes}</p>
                  )}
                </div>

                <div className="shrink-0 text-left text-xs text-slate-300 sm:text-right">
                  <div className="font-medium text-slate-200">{item.owner_role}</div>
                  {Array.isArray(item.depends_on) && item.depends_on.length > 0 && (
                    <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                      After: {item.depends_on.join(', ')}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function BudgetTab({ request, plan }) {
  const items = Array.isArray(plan?.budget?.items) ? plan.budget.items : [];

  const categoryBreakdown = useMemo(() => {
    const totalsByCat = new Map();
    let grandTotal = 0;
    for (const item of items) {
      const cat = item.category || 'Other';
      const val = Number(item.total) || 0;
      grandTotal += val;
      totalsByCat.set(cat, (totalsByCat.get(cat) || 0) + val);
    }
    const denominator = grandTotal > 0 ? grandTotal : 1;
    return Array.from(totalsByCat.entries())
      .map(([category, amount]) => ({
        category,
        amount,
        percent: Math.round((amount / denominator) * 1000) / 10,
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [items]);

  if (!items.length) {
    return <p className="text-sm text-slate-400">No itemized budget generated.</p>;
  }

  const userBudget = Number(request?.budget) || 0;
  const sumOfItems = items.reduce((sum, i) => sum + (Number(i.total) || 0), 0);
  const rawTotalAllocated = Number(plan?.budget?.total_allocated);
  const totalAllocated = Number.isFinite(rawTotalAllocated) ? rawTotalAllocated : sumOfItems;
  const contingency = Number(plan?.budget?.contingency) || 0;
  const remaining = userBudget - totalAllocated;
  const overBudget = userBudget > 0 && totalAllocated > userBudget;
  const contingencyLow = userBudget > 0 && contingency < userBudget * 0.05;

  return (
    <div className="space-y-5">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-[#0b0e16] p-3.5">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
            Target Budget
          </div>
          <div className="mt-1 text-lg font-bold text-slate-100">{formatINR(userBudget)}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0b0e16] p-3.5">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
            Total Allocated
          </div>
          <div className={`mt-1 text-lg font-bold ${overBudget ? 'text-red-400' : 'text-emerald-400'}`}>
            {formatINR(totalAllocated)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0b0e16] p-3.5">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
            Contingency
          </div>
          <div className={`mt-1 text-lg font-bold ${contingencyLow ? 'text-amber-400' : 'text-cyan-300'}`}>
            {formatINR(contingency)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0b0e16] p-3.5">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
            Remaining
          </div>
          <div className={`mt-1 text-lg font-bold ${remaining < 0 ? 'text-red-400' : 'text-slate-100'}`}>
            {formatINR(remaining)}
          </div>
        </div>
      </div>

      {/* Pure CSS/SVG Category Breakdown */}
      <div className="rounded-xl border border-slate-800 bg-[#0b0e16] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Allocation by Category
          </h3>
          <span className="text-xs text-slate-400">Sum: {formatINR(sumOfItems)}</span>
        </div>
        <div className="space-y-3">
          {categoryBreakdown.map((entry, idx) => (
            <div key={entry.category}>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium text-slate-200">{entry.category}</span>
                <span className="font-mono text-slate-300">
                  {formatINR(entry.amount)} ({entry.percent}%)
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800/90">
                <div
                  className={`h-full rounded-full transition-all ${BAR_COLORS[idx % BAR_COLORS.length]}`}
                  style={{ width: `${Math.min(100, Math.max(2, entry.percent))}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Itemized Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#0b0e16]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-800 bg-[#111520] text-[11px] uppercase tracking-wider text-slate-400">
            <tr>
              <th className="px-3.5 py-3">ID</th>
              <th className="px-3.5 py-3">Category</th>
              <th className="px-3.5 py-3">Item</th>
              <th className="px-3.5 py-3 text-right">Qty</th>
              <th className="px-3.5 py-3 text-right">Unit Cost</th>
              <th className="px-3.5 py-3 text-right">Total</th>
              <th className="px-3.5 py-3 text-center">Estimate</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {items.map((item, idx) => {
              const expected = Math.round(Number(item.quantity) * Number(item.unit_cost) * 100) / 100;
              const mathError = Math.abs(expected - Number(item.total)) > 0.01;
              return (
                <tr key={`${item.id}-${idx}`} className="hover:bg-slate-900/50">
                  <td className="px-3.5 py-2.5 font-mono text-slate-400">{item.id}</td>
                  <td className="px-3.5 py-2.5 text-slate-300">{item.category}</td>
                  <td className="px-3.5 py-2.5 font-medium text-slate-100">{item.item}</td>
                  <td className="px-3.5 py-2.5 text-right text-slate-300">{item.quantity}</td>
                  <td className="px-3.5 py-2.5 text-right text-slate-300">
                    {formatINR(item.unit_cost)}
                  </td>
                  <td
                    className={`px-3.5 py-2.5 text-right font-semibold ${
                      mathError ? 'text-red-400' : 'text-slate-100'
                    }`}
                  >
                    {formatINR(item.total)}
                  </td>
                  <td className="px-3.5 py-2.5 text-center">
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-medium ${
                        item.is_estimate
                          ? 'bg-slate-800 text-slate-300'
                          : 'bg-cyan-500/15 text-cyan-300'
                      }`}
                    >
                      {item.is_estimate ? 'Est.' : 'User'}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ChecklistTab({ plan, checkedTasks, onToggleTask }) {
  const [filter, setFilter] = useState('all');
  const tasks = Array.isArray(plan?.checklist) ? plan.checklist : [];

  const groupedByCategory = useMemo(() => {
    const filtered = tasks.filter((task) => {
      const isDone = Boolean(checkedTasks[task.id]);
      if (filter === 'done') return isDone;
      if (filter === 'open') return !isDone;
      return true;
    });

    const map = new Map();
    for (const task of filtered) {
      const cat = task.category || 'General';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat).push(task);
    }
    return Array.from(map.entries());
  }, [tasks, checkedTasks, filter]);

  if (!tasks.length) {
    return <p className="text-sm text-slate-400">No checklist tasks generated.</p>;
  }

  const completed = tasks.filter((t) => checkedTasks[t.id]).length;
  const pct = Math.round((completed / tasks.length) * 100);

  return (
    <div className="space-y-5">
      {/* Progress & Filter Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0b0e16] p-3.5">
        <div className="flex items-center gap-3">
          <span className="text-xs font-medium text-slate-200">
            {completed} / {tasks.length} completed ({pct}%)
          </span>
          <div className="h-2 w-28 overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {[
            { id: 'all', label: 'All' },
            { id: 'open', label: 'Open' },
            { id: 'done', label: 'Done' },
          ].map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setFilter(btn.id)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                filter === btn.id
                  ? 'bg-violet-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      {/* Category Groups */}
      {groupedByCategory.length === 0 ? (
        <p className="text-xs text-slate-400">No tasks match the current filter.</p>
      ) : (
        <div className="space-y-4">
          {groupedByCategory.map(([category, catTasks]) => {
            const catDone = catTasks.filter((t) => checkedTasks[t.id]).length;
            return (
              <div
                key={category}
                className="rounded-xl border border-slate-800/90 bg-[#0b0e16] p-4"
              >
                <div className="mb-3 flex items-center justify-between border-b border-slate-800 pb-2">
                  <h3 className="text-sm font-semibold text-slate-100">{category}</h3>
                  <span className="text-xs text-slate-400">
                    {catDone}/{catTasks.length} done
                  </span>
                </div>

                <div className="space-y-2">
                  {catTasks.map((task, idx) => {
                    const taskKey = task.id || `${category}-${idx}`;
                    const isDone = Boolean(checkedTasks[taskKey]);
                    return (
                      <label
                        key={`${taskKey}-${idx}`}
                        className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
                          isDone
                            ? 'border-slate-800/60 bg-[#111520]/40 opacity-65'
                            : 'border-slate-800/90 bg-[#111520] hover:border-violet-500/40'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isDone}
                          onChange={() => onToggleTask(taskKey)}
                          className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-900 accent-violet-500"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span
                              className={`text-sm font-medium ${
                                isDone ? 'line-through text-slate-400' : 'text-slate-100'
                              }`}
                            >
                              {task.task}
                            </span>
                            <span
                              className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                                task.priority === 'high'
                                  ? 'border-red-500/30 bg-red-500/15 text-red-300'
                                  : task.priority === 'medium'
                                    ? 'border-amber-500/30 bg-amber-500/15 text-amber-300'
                                    : 'border-slate-700 bg-slate-800 text-slate-300'
                              }`}
                            >
                              {task.priority}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-400">
                            <span className="font-mono">{task.id}</span>
                            <span>Owner: {task.owner_role}</span>
                            <span>Due: {task.due_date}</span>
                            <span>Activity: {task.linked_activity_id}</span>
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ScoreRing({ score }) {
  const safeScore = Math.max(0, Math.min(100, Number(score) || 0));
  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (safeScore / 100) * circumference;
  const strokeColor =
    safeScore >= 85 ? '#34d399' : safeScore >= 60 ? '#fbbf24' : '#f87171';

  return (
    <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
      <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80">
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="transparent"
          stroke="#1e293b"
          strokeWidth="7"
        />
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="transparent"
          stroke={strokeColor}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
        />
      </svg>
      <div className="absolute text-center">
        <div className="text-lg font-bold leading-none text-slate-100">{safeScore}</div>
        <div className="text-[10px] text-slate-400">/100</div>
      </div>
    </div>
  );
}

function ReportTab({ result }) {
  const { status, blueprint, plan, validation, audit, history, remaining_warnings, request } = result;
  const isVerified = status === 'verified';
  const feasibility = blueprint?.feasibility || {};
  const verdict = String(feasibility.verdict || '').toLowerCase();
  const assumptions = Array.isArray(plan?.assumptions) ? plan.assumptions : [];
  const warnings = Array.isArray(remaining_warnings) ? remaining_warnings : [];
  const strengths = Array.isArray(audit?.strengths) ? audit.strengths : [];
  const risks = Array.isArray(blueprint?.risks) ? blueprint.risks : [];

  return (
    <div className="space-y-5">
      {/* Status + Score + Feasibility */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div
          className={`flex items-center gap-4 rounded-xl border p-4 ${
            isVerified
              ? 'border-emerald-500/40 bg-emerald-500/10'
              : 'border-amber-500/40 bg-amber-500/10'
          }`}
        >
          <ScoreRing score={validation?.score} />
          <div>
            <span
              className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                isVerified
                  ? 'border-emerald-500/40 bg-emerald-500/20 text-emerald-300'
                  : 'border-amber-500/40 bg-amber-500/20 text-amber-300'
              }`}
            >
              {status}
            </span>
            <h3 className="mt-1.5 text-sm font-semibold text-slate-100">
              {isVerified ? 'Plan verified for execution' : 'Unresolved warnings remain'}
            </h3>
            <p className="mt-0.5 text-xs text-slate-300">
              Validator: {validation?.passed ? 'Passed' : 'Failed'} · Advocate:{' '}
              {audit?.status || 'unknown'}
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0b0e16] p-4 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Mastermind Feasibility
            </span>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                VERDICT_STYLES[verdict] || 'border-slate-700 bg-slate-800 text-slate-300'
              }`}
            >
              {feasibility.verdict || 'unknown'}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap items-baseline gap-2">
            <span className="text-lg font-bold text-slate-100">
              {formatINR(feasibility.min_budget_estimate)}
            </span>
            <span className="text-xs text-slate-400">
              min estimate vs {formatINR(request?.budget)} budget
            </span>
          </div>
          {feasibility.reason && (
            <p className="mt-2 text-xs leading-relaxed text-slate-300">{feasibility.reason}</p>
          )}
          {feasibility.scope_note && (
            <p className="mt-2 rounded-lg border border-amber-500/25 bg-amber-500/5 px-2.5 py-2 text-xs text-amber-200">
              <span className="font-semibold">Scope Note: </span>
              {feasibility.scope_note}
            </p>
          )}
        </div>
      </div>

      {/* Plan Summary */}
      {plan?.summary && (
        <div className="rounded-xl border border-slate-800 bg-[#0b0e16] p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Executive Summary
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-200">{plan.summary}</p>
        </div>
      )}

      {/* Remaining Warnings */}
      <div className="rounded-xl border border-slate-800 bg-[#0b0e16] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Remaining Warnings &amp; Audit Findings ({warnings.length})
          </h3>
          {warnings.length === 0 && (
            <span className="text-xs font-medium text-emerald-400">Zero warnings</span>
          )}
        </div>

        {warnings.length === 0 ? (
          <p className="text-xs text-emerald-300">
            All deterministic validator checks passed and Devil&apos;s Advocate raised no unresolved issues.
          </p>
        ) : (
          <div className="space-y-2.5">
            {warnings.map((w, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-slate-800 bg-[#111520] p-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-cyan-300">
                      {w.source}
                    </span>
                    <span className="font-mono text-slate-300">{w.location}</span>
                  </div>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                      SEVERITY_STYLES[w.severity] || SEVERITY_STYLES.low
                    }`}
                  >
                    {w.severity}
                  </span>
                </div>
                <p className="mt-1.5 text-slate-200">{w.message}</p>
                {w.correction && (
                  <p className="mt-1 text-cyan-300">
                    <span className="font-semibold">Fix: </span>
                    {w.correction}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Round History */}
      {Array.isArray(history) && history.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-[#0b0e16] p-4">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Revision History ({history.length} round{history.length === 1 ? '' : 's'})
          </h3>
          <div className="space-y-2.5">
            {history.map((entry) => (
              <div
                key={entry.round}
                className="rounded-xl border border-slate-800/80 bg-[#111520] p-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-100">
                    {entry.round === 0 ? 'Initial Pass' : `Revision Round ${entry.round}`}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-slate-200">
                      Score: {entry.score}/100
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                      Validator findings: {entry.validator_findings?.length ?? 0}
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                      Advocate: {entry.audit_status} ({entry.audit_issues?.length ?? 0})
                    </span>
                  </div>
                </div>
                {Array.isArray(entry.changes_made) && entry.changes_made.length > 0 && (
                  <ul className="mt-2 list-disc space-y-0.5 pl-4 text-slate-300">
                    {entry.changes_made.map((c, idx) => (
                      <li key={idx}>{c}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Assumptions, Risks & Strengths */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-[#0b0e16] p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Assumptions ({assumptions.length})
          </h3>
          {assumptions.length > 0 ? (
            <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-300">
              {assumptions.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-slate-500">No explicit assumptions listed.</p>
          )}
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0b0e16] p-4 space-y-4">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
              Audit Strengths
            </h3>
            {strengths.length > 0 ? (
              <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-300">
                {strengths.map((s, idx) => (
                  <li key={idx}>{s}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-slate-500">None highlighted.</p>
            )}
          </div>

          {risks.length > 0 && (
            <div className="border-t border-slate-800 pt-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                Key Risks
              </h3>
              <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-300">
                {risks.map((r, idx) => (
                  <li key={idx}>{r}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function HealthScoreDeltaBar({ beforeScore, afterScore }) {
  const before = Math.max(0, Math.min(100, Number(beforeScore) || 0));
  const after = Math.max(0, Math.min(100, Number(afterScore) || 0));
  const delta = after - before;
  const fillColor =
    after >= 85 ? 'bg-emerald-500' : after >= 60 ? 'bg-amber-500' : 'bg-red-500';

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-medium text-slate-300">Plan Health Score</span>
        <div className="flex items-center gap-2 font-mono">
          <span className="text-slate-400">{before}</span>
          <span className="text-slate-500">→</span>
          <span className="font-bold text-slate-100">{after}</span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              delta > 0
                ? 'bg-emerald-500/15 text-emerald-300'
                : delta < 0
                  ? 'bg-red-500/15 text-red-300'
                  : 'bg-slate-800 text-slate-300'
            }`}
          >
            {delta > 0 ? `+${delta}` : delta}
          </span>
        </div>
      </div>
      <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
        {/* Before score ghost track */}
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-slate-600/50"
          style={{ width: `${before}%` }}
        />
        {/* Animated after score bar */}
        <div
          className={`animate-bar-grow relative h-full rounded-full transition-all duration-700 ${fillColor}`}
          style={{ width: `${after}%` }}
        />
      </div>
    </div>
  );
}

function DebateViewTab({ result }) {
  const history = Array.isArray(result?.history) ? result.history : [];

  if (!history.length) {
    return <p className="text-sm text-slate-400">No debate rounds recorded yet.</p>;
  }

  const roundsToRender =
    history.length === 1
      ? [{ roundLabel: 'Round 0 (Initial Review)', before: history[0], after: history[0], isSingle: true }]
      : history.slice(1).map((after, idx) => ({
          roundLabel: `Round ${after.round} Debate`,
          before: history[idx],
          after,
          isSingle: false,
        }));

  const finalRound = history[history.length - 1];
  const hasFinalOpenIssues =
    !roundsToRender[0].isSingle &&
    Array.isArray(finalRound?.audit_issues) &&
    finalRound.audit_issues.length > 0;

  return (
    <div className="space-y-5">
      {roundsToRender.map(({ roundLabel, before, after, isSingle }) => {
        const advocateItems =
          Array.isArray(before?.audit_issues) && before.audit_issues.length > 0
            ? before.audit_issues
            : (before?.validator_findings || []).map((f) => ({
                id: f.id,
                type: f.type,
                severity: f.severity,
                location: f.location,
                evidence: f.evidence,
              }));
        const workhorseChanges = Array.isArray(after?.changes_made)
          ? after.changes_made
          : [];

        return (
          <div
            key={roundLabel}
            className="space-y-4 rounded-xl border border-slate-800 bg-[#0b0e16] p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <h3 className="text-sm font-semibold text-slate-100">{roundLabel}</h3>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                  after?.audit_status === 'approved' && after?.passed
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                }`}
              >
                Post-round: {after?.audit_status || 'reviewed'}
              </span>
            </div>

            <HealthScoreDeltaBar beforeScore={before?.score} afterScore={after?.score} />

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Left: Devil's Advocate */}
              <div className="rounded-xl border border-amber-500/20 bg-[#111520] p-3.5">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                    Devil&apos;s Advocate Found
                  </span>
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
                    {advocateItems.length} issue(s)
                  </span>
                </div>

                {advocateItems.length === 0 ? (
                  <p className="text-xs text-emerald-300">
                    No issues raised — Devil&apos;s Advocate approved this plan.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {advocateItems.map((item, i) => (
                      <li
                        key={`${item.id}-${i}`}
                        className="rounded-lg border border-slate-800 bg-[#0b0e16] p-2.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="font-mono text-[11px] text-slate-400">
                            {item.id} · {item.location || item.type}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                              SEVERITY_STYLES[item.severity] || SEVERITY_STYLES.low
                            }`}
                          >
                            {item.severity}
                          </span>
                        </div>
                        <p className="mt-1.5 leading-relaxed text-slate-200">{item.evidence}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Right: Workhorse */}
              <div className="rounded-xl border border-cyan-500/20 bg-[#111520] p-3.5">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
                    Workhorse Changed
                  </span>
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
                    {workhorseChanges.length} change(s)
                  </span>
                </div>

                {isSingle ? (
                  <p className="text-xs text-slate-300">
                    Initial plan passed audit without requiring a revision round.
                  </p>
                ) : workhorseChanges.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Workhorse updated the plan without populating changes_made entries.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {workhorseChanges.map((change, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2 rounded-lg border border-slate-800 bg-[#0b0e16] p-2.5 text-xs text-slate-200"
                      >
                        <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
                        <span>{change}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        );
      })}

      {hasFinalOpenIssues && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-amber-300">
            Final Advocate Review After Round {finalRound.round} ({finalRound.audit_issues.length} remaining)
          </h4>
          <ul className="mt-2.5 space-y-2">
            {finalRound.audit_issues.map((issue, idx) => (
              <li
                key={`${issue.id}-${idx}`}
                className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-slate-800 bg-[#0b0e16] p-2.5 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <span className="font-mono text-slate-400">{issue.location}: </span>
                  <span className="text-slate-200">{issue.evidence}</span>
                </div>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                    SEVERITY_STYLES[issue.severity] || SEVERITY_STYLES.low
                  }`}
                >
                  {issue.severity}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

const TABS = [
  { id: 'schedule', label: 'Schedule' },
  { id: 'budget', label: 'Budget' },
  { id: 'checklist', label: 'Checklist' },
  { id: 'debate', label: 'Debate View' },
  { id: 'report', label: 'Report' },
];

export default function ResultsTabs({
  result,
  isRunning,
  checkedTasks,
  onToggleTask,
}) {
  const [activeTab, setActiveTab] = useState('schedule');

  if (!result) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-800 bg-[#111520]/60 p-10 text-center">
        <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-violet-500/30 bg-violet-500/10 text-sm font-bold text-violet-300">
          {isRunning ? '•••' : 'AI'}
        </div>
        <h3 className="text-base font-semibold text-slate-100">
          {isRunning ? 'Agents are collaborating...' : 'Ready to build your event plan'}
        </h3>
        <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-400">
          {isRunning
            ? 'Watch the live Agent Timeline above as Mastermind, Workhorse, Validator, and Devil’s Advocate execute.'
            : 'Configure your event details on the left and launch PlanOps to produce a verified schedule, INR budget, checklist, and audit report.'}
        </p>
      </div>
    );
  }

  return (
    <section className="rounded-2xl border border-slate-800/80 bg-[#111520] shadow-xl shadow-black/20">
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-800 px-3 pt-3">
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          let count = null;
          if (tab.id === 'schedule') count = result.plan?.schedule?.length ?? null;
          if (tab.id === 'budget') count = result.plan?.budget?.items?.length ?? null;
          if (tab.id === 'checklist') count = result.plan?.checklist?.length ?? null;
          if (tab.id === 'debate') count = result.history?.length ?? null;
          if (tab.id === 'report') count = result.remaining_warnings?.length ?? null;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-t-xl px-4 py-2.5 text-xs font-semibold transition ${
                isActive
                  ? 'border-b-2 border-violet-500 bg-[#0b0e16] text-white'
                  : 'text-slate-400 hover:bg-slate-900/50 hover:text-slate-200'
              }`}
            >
              <span>{tab.label}</span>
              {count !== null && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                    tab.id === 'report' && count > 0
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="p-4 sm:p-5">
        {activeTab === 'schedule' && <ScheduleTab plan={result.plan} />}
        {activeTab === 'budget' && (
          <BudgetTab request={result.request} plan={result.plan} />
        )}
        {activeTab === 'checklist' && (
          <ChecklistTab
            plan={result.plan}
            checkedTasks={checkedTasks}
            onToggleTask={onToggleTask}
          />
        )}
        {activeTab === 'debate' && <DebateViewTab result={result} />}
        {activeTab === 'report' && <ReportTab result={result} />}
      </div>
    </section>
  );
}
