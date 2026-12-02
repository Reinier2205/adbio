/**
 * Strava Integration - OAuth State Module
 *
 * Stateless, signed OAuth `state` parameter. The payload
 * `{userId, exp, nonce}` is JSON-encoded, HMAC-SHA256 signed with the
 * `STRAVA_STATE_SECRET` Worker secret, and base64url-joined as
 * `<payload>.<signature>`. No KV or Durable Object is required; the
 * callback verifies the signature and a 10-minute expiry (Req 1.2, 1.3).
 */

/** State validity window in milliseconds. */
export const STATE_TTL_MS = 10 * 60 * 1000;

/** Standard base64 -> base64url (no padding). */
function toBase64Url(bytes) {
  let binary = '';
  for (const b of new Uint8Array(bytes)) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** base64url -> Uint8Array. */
function fromBase64Url(str) {
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function hmacKey(secret) {
  const enc = new TextEncoder();
  return crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
}

async function signPayload(secret, payloadString) {
  const key = await hmacKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadString));
  return toBase64Url(sig);
}

/** Constant-time comparison of two strings (length-safe). */
function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Create a signed OAuth state token for a user.
 *
 * @param {object} params
 * @param {string} params.userId current traveler id
 * @param {string} secret STRAVA_STATE_SECRET Worker secret
 * @param {number} [params.now=Date.now()] epoch ms (injectable for tests)
 * @returns {Promise<string>} `<base64url(payload)>.<base64url(hmac)>`
 */
export async function signState({ userId, now = Date.now() }, secret) {
  const payload = {
    userId,
    exp: now + STATE_TTL_MS,
    nonce: toBase64Url(crypto.getRandomValues(new Uint8Array(16))),
  };
  const payloadString = JSON.stringify(payload);
  const encodedPayload = toBase64Url(new TextEncoder().encode(payloadString));
  const signature = await signPayload(secret, payloadString);
  return `${encodedPayload}.${signature}`;
}

/**
 * Verify a signed OAuth state token.
 *
 * Checks signature (constant-time), structure, and expiry against `now`.
 *
 * @param {string} token state token produced by {@link signState}
 * @param {string} secret STRAVA_STATE_SECRET Worker secret
 * @param {number} [now=Date.now()] epoch ms (injectable for tests)
 * @returns {Promise<{userId: string, exp: number, nonce: string}|null>}
 *          the verified payload, or null when the token is invalid or expired
 */
export async function verifyState(token, secret, now = Date.now()) {
  if (typeof token !== 'string') return null;
  const dot = token.lastIndexOf('.');
  if (dot <= 0 || dot === token.length - 1) return null;

  const encodedPayload = token.slice(0, dot);
  const signature = token.slice(dot + 1);

  let payloadString;
  try {
    payloadString = new TextDecoder().decode(fromBase64Url(encodedPayload));
  } catch {
    return null;
  }

  const expected = await signPayload(secret, payloadString);
  if (!timingSafeEqual(signature, expected)) return null;

  let payload;
  try {
    payload = JSON.parse(payloadString);
  } catch {
    return null;
  }
  if (
    !payload ||
    typeof payload !== 'object' ||
    typeof payload.userId !== 'string' ||
    typeof payload.exp !== 'number' ||
    typeof payload.nonce !== 'string'
  ) {
    return null;
  }
  if (payload.exp <= now) return null;

  return payload;
}
