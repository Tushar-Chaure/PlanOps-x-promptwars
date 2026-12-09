import fs from 'node:fs';
import path from 'node:path';
import healthHandler from '../api/health.js';
import agentHandler from '../api/agent.js';
import { validatePlan } from '../src/lib/validator.js';

/**
 * Load .env file into process.env without overwriting existing variables.
 */
function loadDotEnv() {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

/**
 * Invoke a Vercel-style (req, res) handler locally and return { status, body }.
 * @param {Function} handler
 * @param {{ method?: string, body?: any }} options
 * @returns {Promise<{ status: number, body: any }>}
 */
async function invokeHandler(handler, { method = 'GET', body = undefined } = {}) {
  let statusCode = 200;
  let responseBody = null;

  const req = { method, body };
  const res = {
    statusCode: 200,
    setHeader() {},
    status(code) {
      statusCode = code;
      this.statusCode = code;
      return this;
    },
    json(payload) {
      responseBody = payload;
      return this;
    },
    send(payload) {
      responseBody = payload;
      return this;
    },
  };

  await handler(req, res);
  return { status: statusCode, body: responseBody };
}

function addDaysIso(baseDate, days) {
  const dt = new Date(baseDate.getTime() + days * 86_400_000);
  return dt.toISOString().slice(0, 10);
}

async function main() {
  loadDotEnv();

  const health = await invokeHandler(healthHandler, { method: 'GET' });
  console.log('[health]', health.status, health.body);
  if (!health.body?.ok) {
    process.exitCode = 1;
    return;
  }

  if (!process.env.GEMINI_API_KEY?.trim()) {
    console.log('[smoke] GEMINI_API_KEY is not set; skipping live Gemini calls.');
    console.log('[smoke] Copy .env.example to .env and add GEMINI_API_KEY to run the full 3-agent sequence.');
    return;
  }

  const now = new Date();
  const sampleRequest = {
    event_type: 'Community Tech Meetup & Lightning Talks',
    today: addDaysIso(now, 0),
    date: addDaysIso(now, 14),
    budget: 120000,
    guests: 100,
    location: 'Bengaluru',
    duration_hours: 4,
    preferences: 'Vegetarian high-tea, reliable projector/mic AV, registration desk, safety & backup power.',
  };

  console.log('\n[1/3] Calling mastermind...');
  const mRes = await invokeHandler(agentHandler, {
    method: 'POST',
    body: { role: 'mastermind', input: sampleRequest },
  });
  console.log('[mastermind]', mRes.status, `ok=${mRes.body?.ok}`, `ms=${mRes.body?.ms}`);
  if (!mRes.body?.ok) {
    console.error(mRes.body);
    process.exitCode = 1;
    return;
  }
  const blueprint = mRes.body.output;
  console.log('  feasibility:', blueprint.feasibility?.verdict, '| min_budget_estimate:', blueprint.feasibility?.min_budget_estimate);

  console.log('\n[2/3] Calling workhorse...');
  const wRes = await invokeHandler(agentHandler, {
    method: 'POST',
    body: { role: 'workhorse', input: { request: sampleRequest, blueprint } },
  });
  console.log('[workhorse]', wRes.status, `ok=${wRes.body?.ok}`, `ms=${wRes.body?.ms}`);
  if (!wRes.body?.ok) {
    console.error(wRes.body);
    process.exitCode = 1;
    return;
  }
  const plan = wRes.body.output;
  console.log(
    '  schedule:',
    plan.schedule?.length ?? 0,
    '| budget items:',
    plan.budget?.items?.length ?? 0,
    '| total_allocated:',
    plan.budget?.total_allocated
  );

  const validation = validatePlan(plan, sampleRequest);
  console.log('\n[validator] score:', validation.score, '| passed:', validation.passed, '| findings:', validation.findings.length);

  console.log('\n[3/3] Calling advocate...');
  const aRes = await invokeHandler(agentHandler, {
    method: 'POST',
    body: {
      role: 'advocate',
      input: { request: sampleRequest, plan, validator_findings: validation.findings },
    },
  });
  console.log('[advocate]', aRes.status, `ok=${aRes.body?.ok}`, `ms=${aRes.body?.ms}`);
  if (!aRes.body?.ok) {
    console.error(aRes.body);
    process.exitCode = 1;
    return;
  }
  const audit = aRes.body.output;
  console.log('  status:', audit.status, '| issues:', audit.issues?.length ?? 0);
}

main().catch((err) => {
  console.error('[smoke] Unexpected error:', err);
  process.exitCode = 1;
});
