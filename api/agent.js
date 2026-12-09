import { callGemini } from '../server/gemini.js';
import * as mastermind from '../server/prompts/mastermind.js';
import * as workhorse from '../server/prompts/workhorse.js';
import * as advocate from '../server/prompts/advocate.js';

const ROLES = {
  mastermind,
  workhorse,
  advocate,
};

const MAX_GUESTS = 100_000;
const MAX_PREFERENCES_LEN = 2000;
const MAX_LOCATION_LEN = 200;

/**
 * Strip optional markdown code fences around JSON responses.
 * @param {string} text
 * @returns {string}
 */
function stripCodeFences(text) {
  const trimmed = String(text || '').trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced) return fenced[1].trim();
  const innerFence = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (innerFence) return innerFence[1].trim();
  return trimmed;
}

/**
 * Parse raw JSON response after stripping code fences (and recovering outermost JSON object if needed).
 * Rejects primitives/arrays because every agent must return a JSON object.
 * @param {string} raw
 * @returns {Record<string, unknown>}
 */
function parseJsonResponse(raw) {
  const stripped = stripCodeFences(raw);
  let parsed;
  try {
    parsed = JSON.parse(stripped);
  } catch (err) {
    const firstBrace = stripped.indexOf('{');
    const lastBrace = stripped.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      parsed = JSON.parse(stripped.slice(firstBrace, lastBrace + 1));
    } else {
      throw err;
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Model response must be a JSON object.');
  }
  return parsed;
}

/**
 * Check whether value is a real YYYY-MM-DD calendar date.
 * @param {unknown} value
 * @returns {boolean}
 */
function isValidCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Read and parse JSON body when running outside pre-parsed middleware.
 * @param {any} req
 * @returns {Promise<any>}
 */
async function readRequestBody(req) {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      return req.body.trim() ? JSON.parse(req.body) : {};
    }
    if (Buffer.isBuffer(req.body)) {
      const text = req.body.toString('utf8').trim();
      return text ? JSON.parse(text) : {};
    }
    return req.body;
  }

  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? JSON.parse(raw) : {};
}

/**
 * Validate request body for /api/agent.
 * @param {any} body
 * @returns {string | null} Error message or null if valid
 */
function validatePayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return 'Request body must be a JSON object with { role, input }.';
  }

  const { role, input } = body;
  if (typeof role !== 'string' || !(role in ROLES)) {
    return 'Invalid "role". Expected one of: "mastermind", "workhorse", "advocate".';
  }

  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).length === 0) {
    return 'Invalid "input". Expected a non-empty JSON object.';
  }

  if (role === 'mastermind') {
    const required = ['event_type', 'date', 'today', 'budget', 'guests'];
    const missing = required.filter(
      (key) => input[key] === undefined || input[key] === null || String(input[key]).trim() === ''
    );
    if (missing.length > 0) {
      return `Missing required request fields for mastermind: ${missing.join(', ')}.`;
    }
    if (typeof input.event_type !== 'string' || input.event_type.trim().length > 200) {
      return 'Invalid "input.event_type". Expected a string up to 200 characters.';
    }
    if (!isValidCalendarDate(input.today) || !isValidCalendarDate(input.date)) {
      return 'Invalid date format. Expected valid YYYY-MM-DD dates for "today" and "date".';
    }
    if (input.date < input.today) {
      return 'Event date cannot be in the past (date must be on or after today).';
    }
    const budget = Number(input.budget);
    if (!Number.isFinite(budget) || budget <= 0) {
      return 'Invalid "input.budget". Budget must be greater than 0 INR.';
    }
    const guests = Number(input.guests);
    if (!Number.isFinite(guests) || guests < 1 || guests > MAX_GUESTS) {
      return `Invalid "input.guests". Guest count must be between 1 and ${MAX_GUESTS.toLocaleString('en-IN')}.`;
    }
    if (input.location !== undefined && input.location !== null && String(input.location).length > MAX_LOCATION_LEN) {
      return `Invalid "input.location". Maximum ${MAX_LOCATION_LEN} characters.`;
    }
    if (input.duration_hours !== undefined && input.duration_hours !== null && input.duration_hours !== '') {
      const dur = Number(input.duration_hours);
      if (!Number.isFinite(dur) || dur <= 0 || dur > 720) {
        return 'Invalid "input.duration_hours". Expected a positive number up to 720.';
      }
    }
    if (input.preferences !== undefined && input.preferences !== null && String(input.preferences).length > MAX_PREFERENCES_LEN) {
      return `Invalid "input.preferences". Maximum ${MAX_PREFERENCES_LEN} characters allowed.`;
    }
  }

  return null;
}

/**
 * POST /api/agent
 * Body: { role: "mastermind" | "workhorse" | "advocate", input: {...} }
 * @param {any} req
 * @param {any} res
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed. Use POST.' });
  }

  const startedAt = Date.now();
  let body;
  try {
    body = await readRequestBody(req);
  } catch {
    return res.status(400).json({ ok: false, error: 'Malformed JSON in request body.' });
  }

  const validationError = validatePayload(body);
  if (validationError) {
    return res.status(400).json({ ok: false, error: validationError });
  }

  const { role, input } = body;
  const promptModule = ROLES[role];
  const systemPrompt = promptModule.SYSTEM;
  const userMessage = promptModule.buildUserMessage(input);
  const generationConfig = { responseMimeType: 'application/json', temperature: 0.4 };

  try {
    const firstRaw = await callGemini({
      systemPrompt,
      userMessage,
      generationConfig,
    });

    let output;
    try {
      output = parseJsonResponse(firstRaw);
    } catch {
      const retryRaw = await callGemini({
        systemPrompt: `${systemPrompt}\nReturn valid JSON only.`,
        userMessage: `${userMessage}\n\nReturn valid JSON only.`,
        generationConfig,
      });

      try {
        output = parseJsonResponse(retryRaw);
      } catch (retryParseErr) {
        return res.status(500).json({
          ok: false,
          role,
          error: `Model returned invalid JSON after retry: ${retryParseErr.message}`,
          ms: Date.now() - startedAt,
        });
      }
    }

    return res.status(200).json({
      ok: true,
      role,
      output,
      ms: Date.now() - startedAt,
    });
  } catch (err) {
    const status = err.statusCode || 500;
    return res.status(status).json({
      ok: false,
      role,
      error: err.message || 'Internal server error.',
      ms: Date.now() - startedAt,
    });
  }
}
