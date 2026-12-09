const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const REQUEST_TIMEOUT_MS = 45_000;

/**
 * Call the Gemini REST API with a 45-second timeout.
 * Reads GEMINI_API_KEY and GEMINI_MODEL from process.env on the server only.
 *
 * @param {{
 *   systemPrompt: string,
 *   userMessage: string,
 *   generationConfig?: { responseMimeType?: string, temperature?: number }
 * }} params
 * @returns {Promise<string>} Raw text output from Gemini
 */
export async function callGemini({ systemPrompt, userMessage, generationConfig = {} }) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    const err = new Error('Server configuration error: GEMINI_API_KEY is not set.');
    err.statusCode = 500;
    throw err;
  }

  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
  const url = `${GEMINI_BASE_URL}/${encodeURIComponent(model)}:generateContent`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemPrompt }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: userMessage }],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.4,
          ...generationConfig,
        },
      }),
      signal: controller.signal,
    });

    const rawBody = await response.text();
    let payload;
    try {
      payload = rawBody ? JSON.parse(rawBody) : {};
    } catch {
      payload = null;
    }

    if (!response.ok) {
      const apiMsg = payload?.error?.message || rawBody || `HTTP ${response.status}`;
      const err = new Error(`Gemini API error (${response.status}): ${apiMsg}`);
      err.statusCode = response.status >= 400 && response.status < 500 ? 502 : 500;
      throw err;
    }

    const blockReason = payload?.promptFeedback?.blockReason;
    if (blockReason) {
      const err = new Error(`Gemini blocked the prompt: ${blockReason}`);
      err.statusCode = 500;
      throw err;
    }

    const candidate = payload?.candidates?.[0];
    const text = candidate?.content?.parts
      ?.map((part) => (typeof part.text === 'string' ? part.text : ''))
      .join('')
      .trim();

    if (!text) {
      const finishReason = candidate?.finishReason || 'unknown';
      const err = new Error(`Gemini returned an empty response (finishReason: ${finishReason}).`);
      err.statusCode = 500;
      throw err;
    }

    return text;
  } catch (err) {
    if (err.name === 'AbortError') {
      const timeoutErr = new Error('Gemini API request timed out after 45 seconds.');
      timeoutErr.statusCode = 504;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
