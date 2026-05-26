/**
 * Vercel Serverless Function — CORS proxy for GenLayer RPC
 *
 * Browsers cannot call GenLayer's RPC directly due to CORS restrictions.
 * This proxy forwards JSON-RPC requests from the browser to GenLayer,
 * adding proper CORS headers.
 *
 * Deploy: Place this file at `api/genlayer-proxy.js` in your Vercel project.
 */

export default async function handler(req, res) {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const RPC_URL = process.env.GENLAYER_RPC_URL || 'https://rpc-bradbury.genlayer.com';

  try {
    const response = await fetch(RPC_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req.body),
    });

    const data = await response.json();
    res.status(response.status).json(data);
  } catch (err) {
    console.error('Proxy error:', err);
    res.status(502).json({
      error: 'Proxy error',
      message: String(err),
    });
  }
}
