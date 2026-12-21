// Cloudflare Pages Function: GET /api/transcript?v=<videoId>&lang=en
// Returns the video's captions as JSON. Works only for videos that have captions
// (manual or YouTube auto-generated). No audio transcription happens here.

const ANDROID = { name: "ANDROID", version: "19.09.37", ua: "com.google.android.youtube/19.09.37 (Linux; U; Android 14) gzip" };

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

function decode(s) {
  return s
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n));
}

async function playerViaApi(id) {
  const r = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "user-agent": ANDROID.ua,
      "x-youtube-client-name": "3",
      "x-youtube-client-version": ANDROID.version,
    },
    body: JSON.stringify({
      context: { client: { clientName: ANDROID.name, clientVersion: ANDROID.version, androidSdkVersion: 34, hl: "en", gl: "US" } },
      videoId: id, contentCheckOk: true, racyCheckOk: true,
    }),
  });
  if (!r.ok) throw new Error("player API HTTP " + r.status);
  return r.json();
}

async function playerViaPage(id) {
  const r = await fetch(`https://www.youtube.com/watch?v=${id}&hl=en`, {
    headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36", "accept-language": "en-US,en;q=0.9" },
  });
  const html = await r.text();
  const m = html.match(/ytInitialPlayerResponse\s*=\s*(\{.+?\})\s*;\s*(?:var\s|<\/script>)/s);
  if (!m) throw new Error("watch page had no player data");
  return JSON.parse(m[1]);
}

function pickTrack(tracks, lang) {
  const base = (t) => (t.languageCode || "").split("-")[0];
  const want = (lang || "en").split("-")[0];
  return (
    tracks.find((t) => base(t) === want && t.kind !== "asr") ||
    tracks.find((t) => base(t) === want) ||
    tracks.find((t) => t.kind !== "asr") ||
    tracks[0]
  );
}

function parseJson3(body) {
  let j;
  try { j = JSON.parse(body); } catch { return []; }
  const out = [];
  for (const e of j.events || []) {
    if (!e.segs) continue;
    const text = e.segs.map((s) => s.utf8 || "").join("").replace(/\n/g, " ").trim();
    if (text) out.push({ t: Math.round((e.tStartMs || 0) / 1000), text });
  }
  return out;
}

function parseXml(body) {
  const out = [];
  const re = /<(?:text|p)\b[^>]*?(?:start|t)="([\d.]+)"[^>]*>([\s\S]*?)<\/(?:text|p)>/g;
  let m;
  while ((m = re.exec(body))) {
    const raw = m[0].includes("<p") ? Number(m[1]) / 1000 : Number(m[1]);
    const text = decode(m[2].replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
    if (text) out.push({ t: Math.round(raw), text });
  }
  return out;
}

const BROWSER_HEADERS = {
  "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
  "accept-language": "en-US,en;q=0.9",
  referer: "https://www.youtube.com/",
};

// Try the caption URL exactly as YouTube gave it first (its signed parameters matter),
// then with explicit formats. Returns the segments plus a short log of what each try got back.
async function fetchTrack(track) {
  const base = track.baseUrl;
  const bare = base.replace(/&fmt=[^&]*/, "");
  const tries = [base, bare + "&fmt=json3", bare + "&fmt=srv3"];
  const log = [];
  for (const url of tries) {
    try {
      const r = await fetch(url, { headers: BROWSER_HEADERS });
      const body = await r.text();
      log.push(`${r.status}/${body.length}b`);
      if (!body.trim()) continue;
      const segs = body.trim().startsWith("{") ? parseJson3(body) : parseXml(body);
      if (segs.length) return { segs, log };
    } catch (e) {
      log.push("err:" + e.message);
    }
  }
  return { segs: [], log };
}

export async function onRequestGet({ request }) {
  const u = new URL(request.url);

  // Only allow calls from this site's own pages (keeps strangers from using your endpoint)
  const site = request.headers.get("sec-fetch-site");
  const origin = request.headers.get("origin");
  if ((site && site !== "same-origin" && site !== "none") || (origin && new URL(origin).host !== u.host)) {
    return json({ error: "Not allowed" }, 403);
  }

  const id = (u.searchParams.get("v") || "").trim();
  if (!/^[\w-]{11}$/.test(id)) return json({ error: "That doesn't look like a YouTube video ID." }, 400);
  const lang = u.searchParams.get("lang") || "en";

  let player, how = [];
  for (const [name, fn] of [["api", playerViaApi], ["page", playerViaPage]]) {
    try {
      const p = await fn(id);
      const tracks = p?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
      if (tracks?.length) { player = p; how.push(name + ":ok"); break; }
      how.push(name + ":" + (p?.playabilityStatus?.status || "no-captions"));
      player = player || p;
    } catch (e) { how.push(name + ":" + e.message); }
  }

  const tracks = player?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
  if (!tracks?.length) {
    const status = player?.playabilityStatus?.status;
    const blocked = !player || status === "LOGIN_REQUIRED" || status === "UNPLAYABLE";
    return json({
      error: blocked
        ? "YouTube blocked the request from the server (bot check). Try again later, or use the PC script."
        : "This video has no captions, so there is no transcript to fetch. Use the Whisper script on a PC.",
      debug: how,
    }, blocked ? 502 : 404);
  }

  const track = pickTrack(tracks, lang);
  const got = await fetchTrack(track);
  const segments = got.segs;
  how.push("track:" + got.log.join(","));
  if (!segments.length) {
    return json({ error: "Found a caption track but YouTube returned no text for it (likely blocked). Try again, or use the PC script.", debug: how }, 502);
  }

  return json({
    id,
    title: player?.videoDetails?.title || "",
    channel: player?.videoDetails?.author || "",
    language: track.languageCode,
    kind: track.kind === "asr" ? "auto-generated" : "manual",
    available: tracks.map((t) => t.languageCode + (t.kind === "asr" ? " (auto)" : "")),
    segments,
    text: segments.map((s) => s.text).join(" "),
  });
}