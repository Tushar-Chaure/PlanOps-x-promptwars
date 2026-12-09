import { formatINR } from '../utils/format.js';

/**
 * Clean light-theme full plan rendered exclusively in print / Save as PDF mode.
 */
export default function PrintablePlan({ result, checkedTasks }) {
  if (!result) return null;

  const { status, isDemo, request, blueprint, plan, validation, remaining_warnings } = result;
  const feasibility = blueprint?.feasibility || {};
  const schedule = [...(plan?.schedule || [])].sort((a, b) => {
    const dc = String(a.date || '').localeCompare(String(b.date || ''));
    return dc !== 0 ? dc : String(a.start || '').localeCompare(String(b.start || ''));
  });
  const budgetItems = plan?.budget?.items || [];
  const checklist = plan?.checklist || [];
  const assumptions = plan?.assumptions || [];
  const warnings = remaining_warnings || [];

  return (
    <div className="hidden bg-white p-4 text-slate-900 print:block">
      {/* Header */}
      <div className="border-b-2 border-slate-900 pb-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-950">PlanOps</h1>
            <p className="text-xs text-slate-600">Smart event planning and execution</p>
          </div>
          <div className="text-right text-xs text-slate-700">
            <div className="font-semibold uppercase">
              Status: {status} · Health Score: {validation?.score ?? 0}/100
            </div>
            {isDemo && (
              <div className="font-semibold text-amber-700">
                DEMO MODE — Bundled Sample Plan
              </div>
            )}
            <div>Generated for {request?.event_type}</div>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg border border-slate-300 bg-slate-50 p-3 text-xs">
          <div>
            <span className="font-semibold">Event Date:</span> {request?.date}
          </div>
          <div>
            <span className="font-semibold">Guests:</span> {request?.guests}
          </div>
          <div>
            <span className="font-semibold">Budget:</span> {formatINR(request?.budget)}
          </div>
          <div>
            <span className="font-semibold">Location:</span> {request?.location || 'N/A'}
          </div>
          <div>
            <span className="font-semibold">Duration:</span>{' '}
            {request?.duration_hours ? `${request.duration_hours} hrs` : 'N/A'}
          </div>
          <div>
            <span className="font-semibold">Feasibility:</span>{' '}
            <span className="uppercase font-semibold">{feasibility.verdict || 'N/A'}</span>
          </div>
        </div>

        {(feasibility.verdict === 'tight' || feasibility.verdict === 'infeasible') && (
          <div className="mt-3 rounded-lg border border-amber-400 bg-amber-50 p-3 text-xs text-slate-900">
            <div className="font-bold uppercase">
              Budget Warning ({feasibility.verdict}) — Min realistic:{' '}
              {formatINR(feasibility.min_budget_estimate)}
            </div>
            {feasibility.reason && <p className="mt-1">{feasibility.reason}</p>}
            {feasibility.scope_note && (
              <p className="mt-1">
                <span className="font-semibold">Scope Note:</span> {feasibility.scope_note}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Summary */}
      {plan?.summary && (
        <section className="mt-5">
          <h2 className="border-b border-slate-300 pb-1 text-sm font-bold uppercase tracking-wider text-slate-900">
            Executive Summary
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-slate-800">{plan.summary}</p>
        </section>
      )}

      {/* Schedule */}
      <section className="mt-5">
        <h2 className="border-b border-slate-300 pb-1 text-sm font-bold uppercase tracking-wider text-slate-900">
          Schedule ({schedule.length})
        </h2>
        <table className="mt-2 w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-300 bg-slate-100 text-[11px] uppercase text-slate-700">
              <th className="p-2">Date</th>
              <th className="p-2">Time</th>
              <th className="p-2">Track</th>
              <th className="p-2">Activity</th>
              <th className="p-2">Owner</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {schedule.map((item, idx) => (
              <tr key={`${item.id}-${idx}`}>
                <td className="p-2 font-mono">{item.date}</td>
                <td className="p-2 font-mono">
                  {item.start}–{item.end}
                </td>
                <td className="p-2 uppercase">{item.track}</td>
                <td className="p-2">
                  <div className="font-semibold">{item.title}</div>
                  {item.notes && <div className="text-[11px] text-slate-600">{item.notes}</div>}
                </td>
                <td className="p-2">{item.owner_role}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Budget */}
      <section className="mt-5 break-inside-avoid">
        <h2 className="border-b border-slate-300 pb-1 text-sm font-bold uppercase tracking-wider text-slate-900">
          Budget Breakdown
        </h2>
        <table className="mt-2 w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-300 bg-slate-100 text-[11px] uppercase text-slate-700">
              <th className="p-2">Category</th>
              <th className="p-2">Item</th>
              <th className="p-2 text-right">Qty</th>
              <th className="p-2 text-right">Unit Cost</th>
              <th className="p-2 text-right">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {budgetItems.map((item, idx) => (
              <tr key={`${item.id}-${idx}`}>
                <td className="p-2">{item.category}</td>
                <td className="p-2 font-medium">{item.item}</td>
                <td className="p-2 text-right">{item.quantity}</td>
                <td className="p-2 text-right">{formatINR(item.unit_cost)}</td>
                <td className="p-2 text-right font-semibold">{formatINR(item.total)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-slate-400 bg-slate-50 font-bold">
              <td colSpan={4} className="p-2 text-right">
                Total Allocated (Contingency: {formatINR(plan?.budget?.contingency)})
              </td>
              <td className="p-2 text-right">{formatINR(plan?.budget?.total_allocated)}</td>
            </tr>
          </tfoot>
        </table>
      </section>

      {/* Checklist */}
      <section className="mt-5">
        <h2 className="border-b border-slate-300 pb-1 text-sm font-bold uppercase tracking-wider text-slate-900">
          Checklist ({checklist.length})
        </h2>
        <ul className="mt-2 space-y-1.5 text-xs">
          {checklist.map((task, idx) => {
            const taskKey = task.id || `task-${idx}`;
            const done = Boolean(checkedTasks?.[taskKey]);
            return (
              <li key={`${taskKey}-${idx}`} className="flex items-start gap-2 border-b border-slate-100 pb-1">
                <span className="font-mono">{done ? '[x]' : '[ ]'}</span>
                <div className="flex-1">
                  <span className={done ? 'line-through text-slate-500' : 'font-medium'}>
                    {task.task}
                  </span>{' '}
                  <span className="text-slate-600">
                    ({task.category} · {task.owner_role} · Due {task.due_date} · {task.priority})
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Assumptions & Remaining Warnings */}
      <section className="mt-5 grid grid-cols-2 gap-4 break-inside-avoid text-xs">
        <div>
          <h2 className="border-b border-slate-300 pb-1 text-sm font-bold uppercase tracking-wider text-slate-900">
            Assumptions
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-4 text-slate-800">
            {assumptions.length > 0 ? (
              assumptions.map((a, i) => <li key={i}>{a}</li>)
            ) : (
              <li>None listed.</li>
            )}
          </ul>
        </div>
        <div>
          <h2 className="border-b border-slate-300 pb-1 text-sm font-bold uppercase tracking-wider text-slate-900">
            Remaining Warnings ({warnings.length})
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-4 text-slate-800">
            {warnings.length > 0 ? (
              warnings.map((w, i) => (
                <li key={i}>
                  <span className="font-semibold uppercase">[{w.severity}]</span> {w.location}:{' '}
                  {w.message}
                </li>
              ))
            ) : (
              <li>No remaining warnings.</li>
            )}
          </ul>
        </div>
      </section>
    </div>
  );
}
