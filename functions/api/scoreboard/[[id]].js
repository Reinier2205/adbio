// Live scoreboards for TravelGames/scorepad.html. Storage: D1 binding SCORES.
//   POST   /api/scoreboard       {players, low, rounds, ended} -> {id, key}
//   GET    /api/scoreboard/<id>  ?v=<updated> answers {same:true} when nothing changed
//   PUT    /api/scoreboard/<id>  needs "Authorization: Bearer <key>"
//   DELETE /api/scoreboard/<id>  needs the same key
// Only the phone that made the board holds its key; the table keeps a hash of it.
// Table: CREATE TABLE boards (id TEXT PRIMARY KEY, key_hash TEXT NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL);
//        CREATE INDEX boards_updated ON boards (updated);

const KEEP_MS = 30 * 24 * 60 * 60 * 1000;   // boards go 30 days after their last change
const MAX_BOARDS = 2000;
const MAX_BYTES = 40000;

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" },
  });

const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
const random = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const hash = async (text) => hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))));

// Rebuilds the scores from scratch so nothing else can be stored. Returns null when they are not valid.
async function readScores(request) {
  let b;
  try {
    const text = await request.text();
    if (text.length > MAX_BYTES) return null;
    b = JSON.parse(text);
  } catch { return null; }
  if (!b || !Array.isArray(b.players) || !Array.isArray(b.rounds)) return null;
  const n = b.players.length;
  if (n < 1 || n > 30 || b.rounds.length > 300) return null;
  if (!b.players.every((p) => typeof p === "string" && p.trim() && p.length <= 30)) return null;
  const good = (v) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) < 1e9;
  if (!b.rounds.every((r) => Array.isArray(r) && r.length === n && r.every(good))) return null;
  return JSON.stringify({ players: b.players, low: b.low === true, rounds: b.rounds, ended: b.ended === true });
}

export async function onRequest({ request, env, params }) {
  const db = env.SCORES;
  if (!db) return json({ error: "Sharing is not set up." }, 503);
  const path = params.id || [];
  const id = path[0];
  const now = Date.now();
  const method = request.method;

  if (method === "POST" && !path.length) {
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) return json({ error: "Not allowed." }, 403);
    const data = await readScores(request);
    if (!data) return json({ error: "Those scores can't be shared." }, 400);
    await db.prepare("DELETE FROM boards WHERE updated < ?").bind(now - KEEP_MS).run();
    const { n } = await db.prepare("SELECT COUNT(*) AS n FROM boards").first();
    if (n >= MAX_BOARDS) return json({ error: "Too many scoreboards right now." }, 503);
    const newId = random(12), key = random(24);
    await db.prepare("INSERT INTO boards (id, key_hash, data, updated) VALUES (?, ?, ?, ?)")
      .bind(newId, await hash(key), data, now).run();
    return json({ id: newId, key }, 201);
  }

  if (path.length !== 1 || !/^[0-9a-f]{24}$/.test(id)) return json({ error: "Not found." }, 404);
  const row = await db.prepare("SELECT key_hash, data, updated FROM boards WHERE id = ? AND updated >= ?")
    .bind(id, now - KEEP_MS).first();
  if (!row) return json({ error: "Not found." }, 404);

  if (method === "GET") {
    if (new URL(request.url).searchParams.get("v") === String(row.updated)) return json({ same: true });
    return json({ ...JSON.parse(row.data), updated: row.updated });
  }
  if (method !== "PUT" && method !== "DELETE") return json({ error: "Not allowed." }, 405);

  const key = (request.headers.get("authorization") || "").replace(/^Bearer /, "");
  if ((await hash(key)) !== row.key_hash) return json({ error: "Not allowed." }, 403);
  if (method === "DELETE") {
    await db.prepare("DELETE FROM boards WHERE id = ?").bind(id).run();
    return json({ ok: true });
  }
  const data = await readScores(request);
  if (!data) return json({ error: "Those scores can't be shared." }, 400);
  await db.prepare("UPDATE boards SET data = ?, updated = ? WHERE id = ?").bind(data, Math.max(now, row.updated + 1), id).run();
  return json({ ok: true });
}
