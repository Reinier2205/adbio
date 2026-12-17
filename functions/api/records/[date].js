/**
 * Portfolio Pulse — /api/records/:date  (DELETE only)
 */

const KV_KEY = "records";

async function getRecords(env) {
  const raw = await env.PORTFOLIO_RECORDS.get(KV_KEY);
  if (!raw) return [];
  try { return JSON.parse(raw); } catch { return []; }
}

async function putRecords(env, records) {
  await env.PORTFOLIO_RECORDS.put(KV_KEY, JSON.stringify(records));
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}

export async function onRequestDelete({ params, env }) {
  const date = decodeURIComponent(params.date);
  const records = await getRecords(env);
  const filtered = records.filter(r => r.date !== date);
  await putRecords(env, filtered);
  return new Response(null, {
    status: 204,
    headers: { "Access-Control-Allow-Origin": "*" },
  });
}
