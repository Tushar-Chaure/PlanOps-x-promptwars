/**
 * Call the backend PlanOps agent endpoint.
 * Never touches API keys on the client.
 *
 * @param {"mastermind" | "workhorse" | "advocate"} role
 * @param {Record<string, unknown>} input
 * @returns {Promise<{ ok: true, role: string, output: any, ms: number }>}
 */
export async function callAgent(role, input) {
  const response = await fetch('/api/agent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role, input }),
  });

  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`Unexpected non-JSON response from /api/agent (${response.status}).`);
  }

  if (!response.ok || !data?.ok) {
    throw new Error(data?.error || `Agent "${role}" failed with HTTP ${response.status}.`);
  }

  return data;
}
