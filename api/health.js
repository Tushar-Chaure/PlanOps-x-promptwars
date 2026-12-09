/**
 * Health check endpoint for PlanOps API.
 * @param {import('http').IncomingMessage} req
 * @param {any} res
 */
export default function handler(req, res) {
  if (req.method && req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'Method not allowed. Use GET.' });
  }
  return res.status(200).json({ ok: true });
}
