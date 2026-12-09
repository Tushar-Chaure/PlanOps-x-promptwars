const SEVERITY_PENALTY = {
  critical: 25,
  high: 15,
  medium: 7,
  low: 3,
};

/**
 * Parse 24h "HH:MM" into minutes since midnight.
 * @param {unknown} value
 * @returns {number | null}
 */
function parseTimeToMinutes(value) {
  if (typeof value !== 'string') return null;
  const match = value.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/**
 * Check whether a string is a valid YYYY-MM-DD date.
 * @param {unknown} value
 * @returns {boolean}
 */
function isIsoDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
}

/**
 * Deterministically validate a Plan against the EventRequest.
 * Pure function with no side effects.
 *
 * @param {import('../../server/schema.js').Plan} plan
 * @param {import('../../server/schema.js').EventRequest} request
 * @returns {{
 *   findings: Array<{
 *     id: string,
 *     type: string,
 *     severity: "critical" | "high" | "medium" | "low",
 *     evidence: string,
 *     location: string
 *   }>,
 *   score: number,
 *   passed: boolean
 * }}
 */
export function validatePlan(plan, request) {
  const findings = [];
  let seq = 1;

  const addFinding = (type, severity, evidence, location) => {
    findings.push({
      id: `VF-${seq++}`,
      type,
      severity,
      evidence,
      location,
    });
  };

  if (!plan || typeof plan !== 'object') {
    addFinding(
      'invalid_plan',
      'critical',
      'Plan object is missing or malformed.',
      'plan'
    );
    return { findings, score: 75, passed: false };
  }

  const items = Array.isArray(plan.budget?.items) ? plan.budget.items : [];
  let sumOfItemTotals = 0;
  let contingencyItemSum = 0;

  // 1. Each budget item total === quantity * unit_cost (high)
  for (const item of items) {
    const loc = item?.id || item?.item || 'budget.items';
    const qty = Number(item?.quantity);
    const unitCost = Number(item?.unit_cost);
    const total = Number(item?.total);

    if (!Number.isFinite(qty) || !Number.isFinite(unitCost) || !Number.isFinite(total)) {
      addFinding(
        'budget_item_math',
        'high',
        `Item "${item?.item || loc}" has non-numeric quantity (${item?.quantity}), unit_cost (${item?.unit_cost}), or total (${item?.total}).`,
        loc
      );
      continue;
    }

    const expected = Math.round(qty * unitCost * 100) / 100;
    if (Math.abs(expected - total) > 0.01) {
      addFinding(
        'budget_item_math',
        'high',
        `Item "${item?.item || loc}" (${loc}) has quantity ${qty} x unit_cost ${unitCost} = ${expected}, but total is ${total}.`,
        loc
      );
    }

    sumOfItemTotals += total;
    if (
      /contingency/i.test(String(item?.category || '')) ||
      /contingency/i.test(String(item?.item || ''))
    ) {
      contingencyItemSum += total;
    }
  }

  sumOfItemTotals = Math.round(sumOfItemTotals * 100) / 100;
  const declaredTotal = Number(plan.budget?.total_allocated);

  // 2. total_allocated equals the sum of items (high)
  if (!Number.isFinite(declaredTotal) || Math.abs(sumOfItemTotals - declaredTotal) > 0.01) {
    addFinding(
      'budget_total_mismatch',
      'high',
      `Sum of budget item totals is ${sumOfItemTotals} INR, but budget.total_allocated is ${plan.budget?.total_allocated}.`,
      'budget.total_allocated'
    );
  }

  // 3. total_allocated <= request.budget (critical)
  const userBudget = Number(request?.budget);
  if (Number.isFinite(userBudget)) {
    const effectiveTotal = Number.isFinite(declaredTotal)
      ? Math.max(declaredTotal, sumOfItemTotals)
      : sumOfItemTotals;
    if (effectiveTotal > userBudget + 0.01) {
      addFinding(
        'budget_overrun',
        'critical',
        `Allocated budget (${effectiveTotal} INR) exceeds request budget (${userBudget} INR) by ${Math.round((effectiveTotal - userBudget) * 100) / 100} INR.`,
        'budget.total_allocated'
      );
    }

    // 4. contingency >= 5% of budget (medium)
    const minContingency = Math.round(userBudget * 0.05 * 100) / 100;
    const declaredContingency = Number(plan.budget?.contingency);
    const effectiveContingency =
      contingencyItemSum > 0
        ? contingencyItemSum
        : Number.isFinite(declaredContingency)
          ? declaredContingency
          : 0;

    if (effectiveContingency < minContingency - 0.01) {
      addFinding(
        'contingency_too_low',
        'medium',
        `Contingency is ${effectiveContingency} INR, below the required 5% minimum (${minContingency} INR) for a ${userBudget} INR budget.`,
        'budget.contingency'
      );
    }
  }

  const schedule = Array.isArray(plan.schedule) ? plan.schedule : [];
  const byScheduleId = new Map();
  const byActivityId = new Map();
  const mainByDate = new Map();

  for (const item of schedule) {
    const loc = item?.id || item?.activity_id || 'schedule';
    if (item?.id) byScheduleId.set(item.id, item);
    if (item?.activity_id && !byActivityId.has(item.activity_id)) {
      byActivityId.set(item.activity_id, item);
    }

    // 5. schedule dates on/before the event date (high)
    if (!isIsoDate(item?.date)) {
      addFinding(
        'schedule_date_invalid',
        'high',
        `Schedule item ${loc} has invalid date "${item?.date}".`,
        loc
      );
    } else if (isIsoDate(request?.date) && item.date.trim() > request.date.trim()) {
      addFinding(
        'schedule_after_event_date',
        'high',
        `Schedule item ${loc} is scheduled on ${item.date}, after the event date ${request.date}.`,
        loc
      );
    }

    // 6. end > start for every item (high)
    const startMin = parseTimeToMinutes(item?.start);
    const endMin = parseTimeToMinutes(item?.end);
    if (startMin === null || endMin === null) {
      addFinding(
        'invalid_time_range',
        'high',
        `Schedule item ${loc} has invalid start ("${item?.start}") or end ("${item?.end}") time.`,
        loc
      );
    } else if (endMin <= startMin) {
      addFinding(
        'invalid_time_range',
        'high',
        `Schedule item ${loc} ends at ${item.end}, which is not after start ${item.start}.`,
        loc
      );
    }

    if (item?.track === 'main' && isIsoDate(item?.date) && startMin !== null && endMin !== null) {
      const dateKey = item.date.trim();
      if (!mainByDate.has(dateKey)) mainByDate.set(dateKey, []);
      mainByDate.get(dateKey).push({ item, startMin, endMin });
    }
  }

  // 7. same-date overlap between "main" track schedule items (high)
  for (const [dateKey, entries] of mainByDate.entries()) {
    entries.sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);
    for (let i = 1; i < entries.length; i++) {
      const prev = entries[i - 1];
      const curr = entries[i];
      if (curr.startMin < prev.endMin) {
        const currLoc = curr.item.id || curr.item.activity_id || dateKey;
        const prevLoc = prev.item.id || prev.item.activity_id || 'previous';
        addFinding(
          'main_track_overlap',
          'high',
          `Main-track items ${prevLoc} (${prev.item.start}-${prev.item.end}) and ${currLoc} (${curr.item.start}-${curr.item.end}) overlap on ${dateKey}.`,
          currLoc
        );
      }
    }
  }

  // 8. depends_on ids exist, and each dependency ends before the dependent starts (high)
  for (const item of schedule) {
    const loc = item?.id || item?.activity_id || 'schedule';
    const deps = Array.isArray(item?.depends_on) ? item.depends_on : [];
    const itemStart = parseTimeToMinutes(item?.start);

    for (const depId of deps) {
      const dep = byScheduleId.get(depId) || byActivityId.get(depId);
      if (!dep) {
        addFinding(
          'missing_dependency',
          'high',
          `Schedule item ${loc} depends on "${depId}", which does not exist in schedule.`,
          loc
        );
        continue;
      }

      const depEnd = parseTimeToMinutes(dep.end);
      if (isIsoDate(dep.date) && isIsoDate(item.date)) {
        const depDate = dep.date.trim();
        const itemDate = item.date.trim();
        if (
          depDate > itemDate ||
          (depDate === itemDate && depEnd !== null && itemStart !== null && depEnd > itemStart)
        ) {
          addFinding(
            'broken_dependency',
            'high',
            `Dependency ${dep.id || dep.activity_id} (${dep.date} ends ${dep.end}) finishes after dependent ${loc} (${item.date} starts ${item.start}).`,
            loc
          );
        }
      }
    }
  }

  // 9. every schedule item has >= 1 checklist task (medium)
  const checklist = Array.isArray(plan.checklist) ? plan.checklist : [];
  const linkedIds = new Set(
    checklist.map((task) => task?.linked_activity_id).filter(Boolean)
  );

  for (const item of schedule) {
    const hasTask =
      (item?.id && linkedIds.has(item.id)) ||
      (item?.activity_id && linkedIds.has(item.activity_id));
    if (!hasTask) {
      const loc = item?.id || item?.activity_id || 'schedule';
      addFinding(
        'missing_checklist_task',
        'medium',
        `Schedule item ${loc} ("${item?.title || 'Untitled'}") has no linked checklist task.`,
        loc
      );
    }
  }

  // 10. checklist due_date within [today, event date] (medium)
  for (const task of checklist) {
    const loc = task?.id || 'checklist';
    if (!isIsoDate(task?.due_date)) {
      addFinding(
        'checklist_due_date_invalid',
        'medium',
        `Checklist task ${loc} has invalid due_date "${task?.due_date}".`,
        loc
      );
      continue;
    }
    const due = task.due_date.trim();
    const minDate = isIsoDate(request?.today) ? request.today.trim() : null;
    const maxDate = isIsoDate(request?.date) ? request.date.trim() : null;
    if ((minDate && due < minDate) || (maxDate && due > maxDate)) {
      addFinding(
        'checklist_due_date_out_of_range',
        'medium',
        `Checklist task ${loc} due_date ${due} is outside [${minDate || '?'}, ${maxDate || '?'}].`,
        loc
      );
    }
  }

  const totalPenalty = findings.reduce(
    (sum, finding) => sum + (SEVERITY_PENALTY[finding.severity] ?? 0),
    0
  );
  const score = Math.max(0, 100 - totalPenalty);
  const passed = !findings.some(
    (f) => f.severity === 'critical' || f.severity === 'high'
  );

  return { findings, score, passed };
}
