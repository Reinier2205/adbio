/**
 * Portfolio Pulse — /api/records
 * Cloudflare Pages Function backed by KV (binding: PORTFOLIO_RECORDS).
 *
 * KV key: "records" → JSON array of { date, total, funds[] }
 * Records are sorted descending by date before returning.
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

function sortDesc(records) {
  return [...records].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
    },
  });
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}

export async function onRequestGet({ env }) {
  const records = await getRecords(env);
  return json(sortDesc(records));
}

export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  if (!body.date || body.total === undefined) {
    return json({ error: "Missing required fields: date, total" }, 400);
  }

  const records = await getRecords(env);
  // Replace existing record for the same date, or append
  const idx = records.findIndex(r => r.date === body.date);
  if (idx >= 0) {
    records[idx] = body;
  } else {
    records.push(body);
  }
  await putRecords(env, records);
  return json(body, 201);
}
