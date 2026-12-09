import { callGemini } from '../server/gemini.js';
import * as mastermind from '../server/prompts/mastermind.js';
import * as workhorse from '../server/prompts/workhorse.js';
import * as advocate from '../server/prompts/advocate.js';

const ROLES = {
  mastermind,
  workhorse,
  advocate,
};

/**
 * Strip optional markdown code fences around JSON responses.
 * @param {string} text
 * @returns {string}
 */
function stripCodeFences(text) {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

/**
 * Parse raw JSON response after stripping code fences.
 * @param {string} raw
 * @returns {unknown}
 */
function parseJsonResponse(raw) {
  return JSON.parse(stripCodeFences(raw));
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
    const missing = required.filter((key) => input[key] === undefined || input[key] === null || input[key] === '');
    if (missing.length > 0) {
      return `Missing required request fields for mastermind: ${missing.join(', ')}.`;
    }
    if (!Number.isFinite(Number(input.budget)) || Number(input.budget) <= 0) {
      return 'Invalid "input.budget". Expected a positive number (INR).';
    }
    if (!Number.isFinite(Number(input.guests)) || Number(input.guests) <= 0) {
      return 'Invalid "input.guests". Expected a positive number.';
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
