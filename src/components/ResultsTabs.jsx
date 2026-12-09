import { useMemo, useState } from 'react';
import { formatINR } from '../utils/format.js';

const VERDICT_STYLES = {
  feasible: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
  tight: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
  infeasible: 'border-rose-500/40 bg-rose-500/10 text-rose-300',
};

const SEVERITY_STYLES = {
  critical: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  high: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
  medium: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  low: 'bg-slate-700/60 text-slate-300 border-slate-600',
};

const PRIORITY_STYLES = {
  high: 'bg-rose-500/15 text-rose-300',
  medium: 'bg-amber-500/15 text-amber-300',
  low: 'bg-slate-800 text-slate-300',
};

function OverviewTab({ request, blueprint, plan }) {
  const feasibility = blueprint?.feasibility || {};
  const verdict = String(feasibility.verdict || '').toLowerCase();
  const verdictClass = VERDICT_STYLES[verdict] || 'border-slate-700 bg-slate-800 text-slate-200';

  return (
    <div className="space-y-6">
      {/* Feasibility & Executive Summary */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Feasibility Verdict
            </span>
            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase ${verdictClass}`}>
              {feasibility.verdict || 'Pending'}
            </span>
          </div>
          <div className="mt-3 text-2xl font-bold text-slate-100">
            {formatINR(feasibility.min_budget_estimate)}
          </div>
          <div className="text-xs text-slate-400">
            Mastermind min estimate vs {formatINR(request?.budget)} budget
          </div>
          {feasibility.reason && (
            <p className="mt-3 text-sm leading-relaxed text-slate-300">{feasibility.reason}</p>
          )}
          {feasibility.scope_note && (
            <div className="mt-3 rounded-lg border border-amber-500/25 bg-amber-500/5 p-2.5 text-xs text-amber-200">
              <span className="font-semibold">Scope guidance: </span>
              {feasibility.scope_note}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 lg:col-span-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Execution Summary
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-200">
            {plan?.summary || 'Waiting for Workhorse to assemble the execution plan...'}
          </p>

          {Array.isArray(plan?.changes_made) && plan.changes_made.length > 0 && (
            <div className="mt-4 rounded-lg border border-sky-500/25 bg-sky-500/5 p-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-sky-300">
                Changes Made in Revision
              </h4>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-200">
                {plan.changes_made.map((change, idx) => (
                  <li key={idx}>{change}</li>
                ))}
              </ul>
            </div>
          )}

          {Array.isArray(plan?.assumptions) && plan.assumptions.length > 0 && (
            <div className="mt-4">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Working Assumptions
              </h4>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-300">
                {plan.assumptions.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Budget Targets & Risks */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Target Budget Split (Mastermind)
          </h3>
          {Array.isArray(blueprint?.budget_targets) && blueprint.budget_targets.length > 0 ? (
            <div className="mt-3 space-y-3">
              {blueprint.budget_targets.map((target, idx) => {
                const pct = Math.max(0, Math.min(100, Number(target.percent) || 0));
                return (
                  <div key={`${target.category}-${idx}`}>
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="font-medium text-slate-200">{target.category}</span>
                      <span className="text-slate-400">{pct}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full rounded-full bg-indigo-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="mt-3 text-xs text-slate-500">No budget targets yet.</p>
          )}
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Key Logistical Risks
          </h3>
          {Array.isArray(blueprint?.risks) && blueprint.risks.length > 0 ? (
            <ul className="mt-3 space-y-2">
              {blueprint.risks.map((risk, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 rounded-lg border border-slate-800/80 bg-slate-900/60 p-2.5 text-xs text-slate-200"
                >
                  <span className="mt-0.5 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                  <span>{risk}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-xs text-slate-500">No risks listed yet.</p>
          )}
        </div>
      </div>

      {/* Blueprint Phases */}
      {Array.isArray(blueprint?.phases) && blueprint.phases.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Blueprint Phases
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-3">
            {blueprint.phases.map((phase, pIdx) => (
              <div key={`${phase.name}-${pIdx}`} className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
                <h4 className="text-sm font-semibold text-slate-100">{phase.name}</h4>
                <div className="mt-2 space-y-2">
                  {(phase.activities || []).map((act) => (
                    <div key={act.id} className="rounded border border-slate-800 bg-slate-950/70 p-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-indigo-300">{act.id}</span>
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium uppercase ${PRIORITY_STYLES[act.priority] || PRIORITY_STYLES.low}`}>
                          {act.priority}
                        </span>
                      </div>
                      <p className="mt-1 font-medium text-slate-200">{act.name}</p>
                      <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
                        <span>{act.duration_minutes}m</span>
                        <span>· {act.owner_role}</span>
                        {Array.isArray(act.depends_on) && act.depends_on.length > 0 && (
                          <span>· deps: {act.depends_on.join(', ')}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function ScheduleTab({ plan }) {
  const grouped = useMemo(() => {
    const items = Array.isArray(plan?.schedule) ? [...plan.schedule] : [];
    items.sort((a, b) => {
      if (a.date !== b.date) return String(a.date).localeCompare(String(b.date));
      return String(a.start).localeCompare(String(b.start));
    });
    const map = new Map();
    for (const item of items) {
      const key = item.date || 'Unscheduled';
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(item);
    }
    return Array.from(map.entries());
  }, [plan]);

  if (!plan?.schedule?.length) {
    return <p className="text-sm text-slate-400">No schedule items available yet.</p>;
  }

  return (
    <div className="space-y-6">
      {grouped.map(([date, items]) => (
        <div key={date} className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
          <h3 className="mb-3 flex items-center justify-between border-b border-slate-800 pb-2 text-sm font-semibold text-slate-100">
            <span>{date}</span>
            <span className="text-xs font-normal text-slate-400">{items.length} item(s)</span>
          </h3>
          <div className="space-y-2.5">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-2 rounded-lg border border-slate-800 bg-slate-900/60 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-sky-300">
                      {item.start}–{item.end}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                        item.track === 'main'
                          ? 'bg-indigo-500/20 text-indigo-300'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {item.track}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">
                      {item.id} ({item.activity_id})
                    </span>
                  </div>
                  <div className="text-sm font-medium text-slate-100">{item.title}</div>
                  {item.notes && <p className="text-xs text-slate-400">{item.notes}</p>}
                </div>
                <div className="shrink-0 text-left text-xs text-slate-300 sm:text-right">
                  <div className="font-medium">{item.owner_role}</div>
                  {Array.isArray(item.depends_on) && item.depends_on.length > 0 && (
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      Depends on: {item.depends_on.join(', ')}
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
  if (!items.length) {
    return <p className="text-sm text-slate-400">No itemized budget available yet.</p>;
  }

  const computedTotal = items.reduce((sum, item) => sum + (Number(item.total) || 0), 0);
  const declaredTotal = Number(plan?.budget?.total_allocated) || computedTotal;
  const userBudget = Number(request?.budget) || 0;
  const remaining = userBudget - declaredTotal;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
          <div className="text-xs text-slate-400">User Budget</div>
          <div className="mt-1 text-lg font-bold text-slate-100">{formatINR(userBudget)}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
          <div className="text-xs text-slate-400">Total Allocated</div>
          <div className={`mt-1 text-lg font-bold ${declaredTotal > userBudget ? 'text-rose-400' : 'text-emerald-300'}`}>
            {formatINR(declaredTotal)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
          <div className="text-xs text-slate-400">Contingency</div>
          <div className="mt-1 text-lg font-bold text-slate-100">
            {formatINR(plan?.budget?.contingency)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
          <div className="text-xs text-slate-400">Remaining</div>
          <div className={`mt-1 text-lg font-bold ${remaining < 0 ? 'text-rose-400' : 'text-slate-100'}`}>
            {formatINR(remaining)}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/60">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-800 bg-slate-900/80 text-[11px] uppercase tracking-wider text-slate-400">
            <tr>
              <th className="px-3 py-2.5">ID</th>
              <th className="px-3 py-2.5">Category</th>
              <th className="px-3 py-2.5">Item</th>
              <th className="px-3 py-2.5 text-right">Qty</th>
              <th className="px-3 py-2.5 text-right">Unit Cost</th>
              <th className="px-3 py-2.5 text-right">Total</th>
              <th className="px-3 py-2.5 text-center">Source</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {items.map((item, idx) => (
              <tr key={`${item.id}-${idx}`} className="hover:bg-slate-900/40">
                <td className="px-3 py-2.5 font-mono text-slate-400">{item.id}</td>
                <td className="px-3 py-2.5 text-slate-300">{item.category}</td>
                <td className="px-3 py-2.5 font-medium text-slate-100">{item.item}</td>
                <td className="px-3 py-2.5 text-right text-slate-300">{item.quantity}</td>
                <td className="px-3 py-2.5 text-right text-slate-300">{formatINR(item.unit_cost)}</td>
                <td className="px-3 py-2.5 text-right font-semibold text-slate-100">
                  {formatINR(item.total)}
                </td>
                <td className="px-3 py-2.5 text-center">
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                    {item.is_estimate ? 'Estimate' : 'User'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ChecklistTab({ plan, checkedTasks, onToggleTask }) {
  const [priorityFilter, setPriorityFilter] = useState('all');
  const tasks = Array.isArray(plan?.checklist) ? plan.checklist : [];

  const filtered = useMemo(() => {
    if (priorityFilter === 'all') return tasks;
    return tasks.filter((t) => String(t.priority).toLowerCase() === priorityFilter);
  }, [tasks, priorityFilter]);

  if (!tasks.length) {
    return <p className="text-sm text-slate-400">No checklist tasks available yet.</p>;
  }

  const completedCount = tasks.filter((t) => checkedTasks[t.id]).length;
  const pct = Math.round((completedCount / tasks.length) * 100);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
        <div className="flex items-center gap-3">
          <span className="text-xs font-medium text-slate-300">
            {completedCount} of {tasks.length} completed ({pct}%)
          </span>
          <div className="h-2 w-28 overflow-hidden rounded-full bg-slate-800">
            <div className="h-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {['all', 'high', 'medium', 'low'].map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPriorityFilter(p)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize transition ${
                priorityFilter === p
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        {filtered.map((task) => {
          const done = Boolean(checkedTasks[task.id]);
          return (
            <label
              key={task.id}
              className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition ${
                done
                  ? 'border-slate-800/70 bg-slate-950/40 opacity-70'
                  : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
              }`}
            >
              <input
                type="checkbox"
                checked={done}
                onChange={() => onToggleTask(task.id)}
                className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-900 text-indigo-500 focus:ring-indigo-500"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`text-sm font-medium ${done ? 'line-through text-slate-400' : 'text-slate-100'}`}>
                    {task.task}
                  </span>
                  <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${PRIORITY_STYLES[task.priority] || PRIORITY_STYLES.low}`}>
                    {task.priority}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-400">
                  <span className="font-mono">{task.id}</span>
                  <span>{task.category}</span>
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
}

function AuditTab({ audit, validatorFindings, onRevise, isRunning }) {
  const status = audit?.status;
  const issues = Array.isArray(audit?.issues) ? audit.issues : [];
  const strengths = Array.isArray(audit?.strengths) ? audit.strengths : [];
  const corrections = Array.isArray(audit?.correction_instructions)
    ? audit.correction_instructions
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Audit Status
          </span>
          {status ? (
            <span
              className={`rounded-full border px-3 py-0.5 text-xs font-semibold uppercase ${
                status === 'approved'
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
              }`}
            >
              {status.replace('_', ' ')}
            </span>
          ) : (
            <span className="text-xs text-slate-400">Not audited yet</span>
          )}
        </div>

        {audit && (
          <button
            type="button"
            disabled={isRunning}
            onClick={onRevise}
            className="rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isRunning ? 'Running Revision...' : 'Revise with Workhorse'}
          </button>
        )}
      </div>

      {strengths.length > 0 && (
        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
            Strengths
          </h3>
          <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-200">
            {strengths.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      )}

      {issues.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Audit Issues ({issues.length})
          </h3>
          {issues.map((issue, idx) => (
            <div key={`${issue.id}-${idx}`} className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-slate-400">{issue.id}</span>
                  <span className="text-xs font-semibold text-slate-200">{issue.type}</span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-slate-300">
                    {issue.location}
                  </span>
                </div>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                    SEVERITY_STYLES[issue.severity] || SEVERITY_STYLES.low
                  }`}
                >
                  {issue.severity}
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-300">
                <span className="font-semibold text-slate-200">Evidence: </span>
                {issue.evidence}
              </p>
              <p className="mt-1 text-xs text-sky-300">
                <span className="font-semibold">Correction: </span>
                {issue.correction}
              </p>
            </div>
          ))}
        </div>
      )}

      {corrections.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Correction Instructions
          </h3>
          <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs text-slate-200">
            {corrections.map((inst, idx) => (
              <li key={idx}>{inst}</li>
            ))}
          </ol>
        </div>
      )}

      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Deterministic Validator Findings ({validatorFindings.length})
        </h3>
        {validatorFindings.length === 0 ? (
          <p className="mt-2 text-xs text-emerald-300">
            All deterministic checks passed (budget math, budget cap, contingency, schedule overlaps, dependencies, and checklist links).
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {validatorFindings.map((finding) => (
              <li key={finding.id} className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-slate-300">
                    {finding.id} · {finding.type} ({finding.location})
                  </span>
                  <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${SEVERITY_STYLES[finding.severity] || SEVERITY_STYLES.low}`}>
                    {finding.severity}
                  </span>
                </div>
                <p className="mt-1 text-slate-300">{finding.evidence}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'budget', label: 'Budget' },
  { id: 'checklist', label: 'Checklist' },
  { id: 'audit', label: 'Audit & Validator' },
];

export default function ResultsTabs({
  request,
  blueprint,
  plan,
  audit,
  validatorFindings,
  checkedTasks,
  onToggleTask,
  onRevise,
  isRunning,
}) {
  const [activeTab, setActiveTab] = useState('overview');

  if (!blueprint && !plan && !audit) {
    return (
      <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/40 p-10 text-center">
        <h3 className="text-base font-semibold text-slate-200">Ready to plan with PlanOps</h3>
        <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-slate-400">
          Enter your event details or pick a sample template, then launch the three collaborating agents:
          Mastermind (blueprint), Workhorse (execution plan), and Devil&apos;s Advocate (audit).
        </p>
      </div>
    );
  }

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/70">
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-800 px-3 pt-3">
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          let badge = null;
          if (tab.id === 'audit' && audit?.issues?.length) {
            badge = audit.issues.length;
          } else if (tab.id === 'schedule' && plan?.schedule?.length) {
            badge = plan.schedule.length;
          } else if (tab.id === 'checklist' && plan?.checklist?.length) {
            badge = plan.checklist.length;
          }
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-t-lg px-3.5 py-2 text-xs font-semibold transition ${
                isActive
                  ? 'border-b-2 border-indigo-500 bg-slate-950/70 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span>{tab.label}</span>
              {badge !== null && (
                <span className="rounded-full bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="p-4">
        {activeTab === 'overview' && (
          <OverviewTab request={request} blueprint={blueprint} plan={plan} />
        )}
        {activeTab === 'schedule' && <ScheduleTab plan={plan} />}
        {activeTab === 'budget' && <BudgetTab request={request} plan={plan} />}
        {activeTab === 'checklist' && (
          <ChecklistTab
            plan={plan}
            checkedTasks={checkedTasks}
            onToggleTask={onToggleTask}
          />
        )}
        {activeTab === 'audit' && (
          <AuditTab
            audit={audit}
            validatorFindings={validatorFindings}
            onRevise={onRevise}
            isRunning={isRunning}
          />
        )}
      </div>
    </section>
  );
}
