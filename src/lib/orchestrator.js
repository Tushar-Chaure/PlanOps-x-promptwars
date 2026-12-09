import { validatePlan } from './validator.js';

const MAX_REVISION_ROUNDS = 2;
const CLIENT_TIMEOUT_MS = 55_000;

/**
 * Call /api/agent once with an AbortController timeout.
 * @param {"mastermind" | "workhorse" | "advocate"} role
 * @param {Record<string, unknown>} input
 * @returns {Promise<{ ok: true, role: string, output: any, ms: number }>}
 */
async function postAgent(role, input) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);

  try {
    const response = await fetch('/api/agent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role, input }),
      signal: controller.signal,
    });

    const text = await response.text();
    let data;
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      throw new Error(`Invalid JSON response from /api/agent (${response.status}).`);
    }

    if (!response.ok || !data?.ok) {
      throw new Error(data?.error || `Agent "${role}" failed with HTTP ${response.status}.`);
    }

    return data;
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error(`Request to "${role}" timed out after ${Math.round(CLIENT_TIMEOUT_MS / 1000)}s.`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Call /api/agent, retrying once on failure before surfacing a clear error.
 * Emits real start/done/error events via onEvent.
 *
 * @param {"mastermind" | "workhorse" | "advocate"} role
 * @param {Record<string, unknown>} input
 * @param {Function} onEvent
 * @param {{ startMessage: string, doneDetail: (res: any) => string, round?: number }} meta
 */
async function callAgentWithRetry(role, input, onEvent, meta) {
  const emit = (event) => {
    if (typeof onEvent === 'function') {
      onEvent({ ...event, round: meta.round });
    }
  };

  const startedAt = Date.now();
  emit({
    agent: role,
    status: 'running',
    message: meta.startMessage,
    ms: null,
    detail: '',
  });

  let lastError;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const result = await postAgent(role, input);
      const elapsed = typeof result.ms === 'number' ? result.ms : Date.now() - startedAt;
      const detail = meta.doneDetail ? meta.doneDetail(result) : 'Completed';
      emit({
        agent: role,
        status: 'done',
        message: `${meta.startMessage} — completed`,
        ms: elapsed,
        detail: attempt === 2 ? `${detail} (succeeded on retry)` : detail,
      });
      return result;
    } catch (err) {
      lastError = err;
      if (attempt === 1) {
        emit({
          agent: role,
          status: 'running',
          message: `${meta.startMessage} — retrying after error`,
          ms: Date.now() - startedAt,
          detail: err?.message || 'Attempt 1 failed, retrying once...',
        });
      }
    }
  }

  const clearMessage = `${role} failed after retry: ${lastError?.message || 'Unknown error'}`;
  emit({
    agent: role,
    status: 'error',
    message: clearMessage,
    ms: Date.now() - startedAt,
    detail: lastError?.message || 'Unknown error',
  });
  throw new Error(clearMessage);
}

/**
 * Run deterministic validator and emit real start/done events.
 * @param {any} plan
 * @param {any} request
 * @param {Function} onEvent
 * @param {number} round
 */
function runValidationStep(plan, request, onEvent, round) {
  const emit = (event) => {
    if (typeof onEvent === 'function') {
      onEvent({ ...event, round });
    }
  };

  const t0 = performance.now();
  emit({
    agent: 'validator',
    status: 'running',
    message: `Validating plan rules (Round ${round})`,
    ms: null,
    detail: '',
  });

  const validation = validatePlan(plan, request);
  const ms = Math.round(performance.now() - t0);

  emit({
    agent: 'validator',
    status: 'done',
    message: validation.passed
      ? `Validator passed (${validation.score}/100)`
      : `Validator flagged ${validation.findings.length} finding(s) (${validation.score}/100)`,
    ms,
    detail: `Score ${validation.score}/100 · ${validation.findings.length} finding(s)`,
  });

  return validation;
}

/**
 * Collect remaining unresolved warnings honestly from final validation and audit.
 * @param {ReturnType<typeof validatePlan>} validation
 * @param {any} audit
 * @returns {Array<{ source: "validator" | "advocate", severity: string, location: string, message: string, correction?: string }>}
 */
function collectRemainingWarnings(validation, audit) {
  const warnings = [];
  for (const f of validation?.findings || []) {
    warnings.push({
      source: 'validator',
      severity: f.severity,
      location: f.location,
      message: f.evidence,
    });
  }
  for (const issue of audit?.issues || []) {
    warnings.push({
      source: 'advocate',
      severity: issue.severity,
      location: issue.location,
      message: issue.evidence,
      correction: issue.correction,
    });
  }
  return warnings;
}

/**
 * Deterministic PlanOps multi-agent orchestrator.
 * Sequence:
 * 1. Mastermind -> Blueprint
 * 2. Workhorse -> initial Plan
 * 3. validatePlan + Devil's Advocate
 * 4. Up to 2 revision rounds if advocate needs_revision OR validator failed
 *
 * @param {import('../../server/schema.js').EventRequest} request
 * @param {(event: { agent: string, status: "running" | "done" | "error", message: string, ms: number | null, detail: string, round?: number }) => void} [onEvent]
 * @returns {Promise<{
 *   status: "verified" | "unresolved",
 *   request: any,
 *   blueprint: any,
 *   plan: any,
 *   validation: { findings: any[], score: number, passed: boolean },
 *   audit: any,
 *   history: Array<{ round: number, score: number, passed: boolean, validator_findings: any[], audit_status: string, audit_issues: any[], changes_made: string[] }>,
 *   remaining_warnings: any[],
 *   rounds: number
 * }>}
 */
export async function runPlanOps(request, onEvent) {
  const history = [];

  // Step 1: Mastermind
  const masterRes = await callAgentWithRetry('mastermind', request, onEvent, {
    round: 0,
    startMessage: 'Mastermind designing event blueprint & feasibility',
    doneDetail: (res) => `Verdict: ${res.output?.feasibility?.verdict || 'ready'}`,
  });
  const blueprint = masterRes.output;

  // Step 2: Workhorse (initial plan)
  const workRes = await callAgentWithRetry(
    'workhorse',
    { request, blueprint },
    onEvent,
    {
      round: 0,
      startMessage: 'Workhorse building schedule, INR budget & checklist',
      doneDetail: (res) =>
        `${res.output?.schedule?.length ?? 0} schedule items · ${res.output?.budget?.items?.length ?? 0} budget lines`,
    }
  );
  let plan = workRes.output;

  // Step 3: Validate + Devil's Advocate (Round 0)
  let validation = runValidationStep(plan, request, onEvent, 0);
  let advRes = await callAgentWithRetry(
    'advocate',
    { request, plan, validator_findings: validation.findings },
    onEvent,
    {
      round: 0,
      startMessage: "Devil's Advocate auditing initial plan",
      doneDetail: (res) =>
        `${res.output?.status || 'done'} · ${res.output?.issues?.length ?? 0} issue(s)`,
    }
  );
  let audit = advRes.output;

  history.push({
    round: 0,
    score: validation.score,
    passed: validation.passed,
    validator_findings: validation.findings,
    audit_status: audit?.status || 'unknown',
    audit_issues: Array.isArray(audit?.issues) ? audit.issues : [],
    changes_made: Array.isArray(plan?.changes_made) ? plan.changes_made : [],
  });

  // Step 4: Up to 2 deterministic revision rounds
  let rounds = 0;
  while (
    (audit?.status === 'needs_revision' || !validation.passed) &&
    rounds < MAX_REVISION_ROUNDS
  ) {
    rounds += 1;

    const revWorkRes = await callAgentWithRetry(
      'workhorse',
      {
        request,
        blueprint,
        previous_plan: plan,
        audit,
        validator_findings: validation.findings,
      },
      onEvent,
      {
        round: rounds,
        startMessage: `Workhorse executing revision round ${rounds}`,
        doneDetail: (res) =>
          `${res.output?.changes_made?.length ?? 0} change(s) applied`,
      }
    );
    plan = revWorkRes.output;

    validation = runValidationStep(plan, request, onEvent, rounds);

    advRes = await callAgentWithRetry(
      'advocate',
      { request, plan, validator_findings: validation.findings },
      onEvent,
      {
        round: rounds,
        startMessage: `Devil's Advocate re-auditing revision round ${rounds}`,
        doneDetail: (res) =>
          `${res.output?.status || 'done'} · ${res.output?.issues?.length ?? 0} issue(s)`,
      }
    );
    audit = advRes.output;

    history.push({
      round: rounds,
      score: validation.score,
      passed: validation.passed,
      validator_findings: validation.findings,
      audit_status: audit?.status || 'unknown',
      audit_issues: Array.isArray(audit?.issues) ? audit.issues : [],
      changes_made: Array.isArray(plan?.changes_made) ? plan.changes_made : [],
    });
  }

  const finalStatus =
    validation.passed && audit?.status === 'approved' ? 'verified' : 'unresolved';

  return {
    status: finalStatus,
    request,
    blueprint,
    plan,
    validation,
    audit,
    history,
    remaining_warnings: collectRemainingWarnings(validation, audit),
    rounds,
  };
}
