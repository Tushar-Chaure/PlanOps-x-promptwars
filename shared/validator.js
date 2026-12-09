/**
 * Parse "HH:MM" into minutes since midnight. Returns null if invalid.
 * @param {string} hhmm
 * @returns {number | null}
 */
function parseTimeToMinutes(hhmm) {
  if (typeof hhmm !== 'string') return null;
  const match = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

/**
 * Check if string is YYYY-MM-DD.
 * @param {string} value
 * @returns {boolean}
 */
function isIsoDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
}

/**
 * Run deterministic checks on a Workhorse Plan against the original Request and Blueprint.
 * Returns an array of authoritative findings for Devil's Advocate and Workhorse revision mode.
 *
 * @param {import('../server/schema.js').EventRequest} request
 * @param {import('../server/schema.js').Blueprint} blueprint
 * @param {import('../server/schema.js').Plan} plan
 * @returns {Array<{
 *   id: string,
 *   type: string,
 *   severity: "critical" | "high" | "medium" | "low",
 *   location: string,
 *   evidence: string,
 *   correction: string
 * }>}
 */
export function validatePlan(request, blueprint, plan) {
  const findings = [];
  let seq = 1;
  const push = (type, severity, location, evidence, correction) => {
    findings.push({
      id: `VF-${seq++}`,
      type,
      severity,
      location,
      evidence,
      correction,
    });
  };

  if (!plan || typeof plan !== 'object') {
    push('schema', 'critical', 'plan', 'Plan payload is missing or not an object.', 'Return a valid Plan JSON object.');
    return findings;
  }

  // 1. Budget math & limits
  const items = Array.isArray(plan.budget?.items) ? plan.budget.items : [];
  let computedSum = 0;
  let contingencyTotal = 0;

  for (const item of items) {
    const qty = Number(item.quantity);
    const unit = Number(item.unit_cost);
    const total = Number(item.total);
    const loc = item.id || item.item || 'budget.item';

    if (!Number.isFinite(qty) || !Number.isFinite(unit) || !Number.isFinite(total)) {
      push(
        'budget_math',
        'critical',
        loc,
        `Item "${item.item || loc}" has non-numeric quantity (${item.quantity}), unit_cost (${item.unit_cost}), or total (${item.total}).`,
        'Provide valid numbers for quantity, unit_cost, and total = quantity * unit_cost.'
      );
      continue;
    }

    const expected = Math.round(qty * unit * 100) / 100;
    if (Math.abs(expected - total) > 0.01) {
      push(
        'budget_math',
        'critical',
        loc,
        `Item "${item.item || loc}" (${loc}) has quantity ${qty} x unit_cost ${unit} = ${expected}, but total is ${total}.`,
        `Update ${loc}.total to ${expected} and recompute total_allocated.`
      );
    }

    computedSum += expected;
    if (
      /contingency/i.test(String(item.category || '')) ||
      /contingency/i.test(String(item.item || ''))
    ) {
      contingencyTotal += expected;
    }
  }

  computedSum = Math.round(computedSum * 100) / 100;
  const declaredTotal = Number(plan.budget?.total_allocated);
  if (!Number.isFinite(declaredTotal) || Math.abs(computedSum - declaredTotal) > 0.01) {
    push(
      'budget_total_mismatch',
      'critical',
      'budget.total_allocated',
      `Sum of line items is ${computedSum} INR, but budget.total_allocated is ${plan.budget?.total_allocated}.`,
      `Set budget.total_allocated to ${computedSum}.`
    );
  }

  const userBudget = Number(request?.budget);
  if (Number.isFinite(userBudget) && computedSum > userBudget) {
    push(
      'budget_overrun',
      'critical',
      'budget.total_allocated',
      `Computed total ${computedSum} INR exceeds user budget of ${userBudget} INR by ${Math.round((computedSum - userBudget) * 100) / 100} INR.`,
      `Reduce line item costs or scope so total_allocated <= ${userBudget} INR.`
    );
  }

  if (Number.isFinite(userBudget)) {
    const minContingency = Math.round(userBudget * 0.05 * 100) / 100;
    const effectiveContingency = Math.max(
      contingencyTotal,
      Number.isFinite(Number(plan.budget?.contingency)) ? Number(plan.budget.contingency) : 0
    );
    if (contingencyTotal < minContingency - 0.01) {
      push(
        'contingency_low',
        'high',
        'budget.contingency',
        `Contingency line items sum to ${contingencyTotal} INR (budget.contingency=${effectiveContingency}), which is below 5% of ${userBudget} INR (${minContingency} INR).`,
        `Include a Contingency line item of at least ${minContingency} INR while keeping total_allocated <= ${userBudget} INR.`
      );
    }
  }

  // 2. Schedule validation
  const schedule = Array.isArray(plan.schedule) ? plan.schedule : [];
  const blueprintActivities = Array.isArray(blueprint?.phases)
    ? blueprint.phases.flatMap((phase) => (Array.isArray(phase.activities) ? phase.activities : []))
    : [];

  const scheduledActivityIds = new Set(schedule.map((s) => s.activity_id).filter(Boolean));
  for (const act of blueprintActivities) {
    if (act?.id && !scheduledActivityIds.has(act.id)) {
      push(
        'missing_activity',
        'high',
        act.id,
        `Blueprint activity ${act.id} ("${act.name}") is missing from schedule.`,
        `Add a schedule entry with activity_id "${act.id}".`
      );
    }
  }

  const byScheduleId = new Map();
  const byActivityId = new Map();
  const mainByDate = new Map();

  for (const item of schedule) {
    const loc = item.id || item.activity_id || 'schedule';
    if (item.id) byScheduleId.set(item.id, item);
    if (item.activity_id && !byActivityId.has(item.activity_id)) {
      byActivityId.set(item.activity_id, item);
    }

    const startMin = parseTimeToMinutes(item.start);
    const endMin = parseTimeToMinutes(item.end);
    if (startMin === null || endMin === null) {
      push(
        'invalid_time',
        'high',
        loc,
        `Schedule item ${loc} has invalid start ("${item.start}") or end ("${item.end}") time.`,
        'Use valid 24-hour "HH:MM" times.'
      );
    } else if (endMin <= startMin) {
      push(
        'invalid_time_range',
        'high',
        loc,
        `Schedule item ${loc} ends at ${item.end} which is not after start ${item.start}.`,
        'Ensure end time is strictly after start time.'
      );
    }

    if (!isIsoDate(item.date)) {
      push(
        'invalid_date',
        'high',
        loc,
        `Schedule item ${loc} has invalid date "${item.date}".`,
        'Use YYYY-MM-DD date format.'
      );
    } else if (request?.today && request?.date) {
      if (item.date < request.today || item.date > request.date) {
        push(
          'schedule_out_of_range',
          'high',
          loc,
          `Schedule item ${loc} is on ${item.date}, outside [${request.today}, ${request.date}].`,
          `Schedule ${loc} between ${request.today} and ${request.date}.`
        );
      }
    }

    if (item.track === 'main' && isIsoDate(item.date) && startMin !== null && endMin !== null) {
      if (!mainByDate.has(item.date)) mainByDate.set(item.date, []);
      mainByDate.get(item.date).push({ item, startMin, endMin });
    }
  }

  // Main-track overlap check
  for (const [date, entries] of mainByDate.entries()) {
    entries.sort((a, b) => a.startMin - b.startMin);
    for (let i = 1; i < entries.length; i++) {
      const prev = entries[i - 1];
      const curr = entries[i];
      if (curr.startMin < prev.endMin) {
        push(
          'main_track_overlap',
          'critical',
          curr.item.id || curr.item.activity_id || date,
          `Main-track items ${prev.item.id} (${prev.item.start}-${prev.item.end}) and ${curr.item.id} (${curr.item.start}-${curr.item.end}) overlap on ${date}.`,
          `Adjust start/end times on ${date} or move one parallel item to track "support" with a different owner.`
        );
      }
    }
  }

  // Dependency ordering check
  for (const item of schedule) {
    const loc = item.id || item.activity_id || 'schedule';
    const deps = Array.isArray(item.depends_on) ? item.depends_on : [];
    const itemStart = parseTimeToMinutes(item.start);

    for (const depId of deps) {
      const dep = byScheduleId.get(depId) || byActivityId.get(depId);
      if (!dep) {
        push(
          'missing_dependency',
          'high',
          loc,
          `Schedule item ${loc} depends on "${depId}", which was not found in schedule.`,
          `Schedule "${depId}" or fix depends_on on ${loc}.`
        );
        continue;
      }
      const depEnd = parseTimeToMinutes(dep.end);
      if (isIsoDate(dep.date) && isIsoDate(item.date)) {
        if (dep.date > item.date || (dep.date === item.date && depEnd !== null && itemStart !== null && depEnd > itemStart)) {
          push(
            'broken_dependency',
            'high',
            loc,
            `Dependency ${dep.id} (${dep.date} ends ${dep.end}) finishes after dependent ${loc} (${item.date} starts ${item.start}).`,
            `Schedule ${loc} to start at or after ${dep.date} ${dep.end}.`
          );
        }
      }
    }
  }

  // 3. Checklist coverage & date bounds
  const checklist = Array.isArray(plan.checklist) ? plan.checklist : [];
  const linkedIds = new Set(checklist.map((c) => c.linked_activity_id).filter(Boolean));

  for (const item of schedule) {
    const hasMatch = (item.id && linkedIds.has(item.id)) || (item.activity_id && linkedIds.has(item.activity_id));
    if (!hasMatch) {
      const ref = item.activity_id || item.id;
      push(
        'missing_checklist_task',
        'medium',
        ref,
        `Schedule item ${item.id} (activity_id ${item.activity_id}) has no linked checklist task.`,
        `Add at least one checklist item with linked_activity_id "${ref}".`
      );
    }
  }

  for (const task of checklist) {
    const loc = task.id || 'checklist';
    if (!isIsoDate(task.due_date)) {
      push(
        'invalid_due_date',
        'medium',
        loc,
        `Checklist task ${loc} has invalid due_date "${task.due_date}".`,
        'Use YYYY-MM-DD format for due_date.'
      );
    } else if (request?.today && request?.date) {
      if (task.due_date < request.today || task.due_date > request.date) {
        push(
          'due_date_out_of_range',
          'medium',
          loc,
          `Checklist task ${loc} due_date ${task.due_date} is outside [${request.today}, ${request.date}].`,
          `Set ${loc}.due_date between ${request.today} and ${request.date}.`
        );
      }
    }
  }

  return findings;
}
