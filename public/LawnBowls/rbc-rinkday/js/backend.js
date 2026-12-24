// The connection to Supabase, and the plain-language version of what can go wrong.
import { config } from './config.js';

const TIMEOUT = 15000;
const TIMEOUT_PHOTO = 60000; // A photo takes a while on mobile data.
const NO_SIGNAL = 'We could not reach the club’s records. Check your signal, then try again.';

export class AppError extends Error {
  // refused: the club's records said no, so sending the same thing again will not help.
  constructor(message, { signedOut = false, refused = false } = {}) {
    super(message);
    this.signedOut = signedOut;
    this.refused = refused;
  }
}

let connecting;

export function connect() {
  connecting ??= loadLibrary().then(
    () => window.supabase.createClient(config.supabaseUrl, config.supabaseKey, {
      auth: { flowType: 'pkce', storageKey: 'rbc-sign-in' },
      global: { fetch: fetchWithTimeout },
      db: { retry: false }, // It would retry silently for a long time. "Try again" is clearer.
    }),
    (error) => { connecting = undefined; throw error; },
  );
  return connecting;
}

// Example: request((db) => db.from('rbc_players').select('name'))
export async function request(ask) {
  const { data, error, status } = await ask(await connect());
  if (error) throw explain(error, status);
  return data;
}

export function explain(error, status = error.status) {
  if (!status) return new AppError(NO_SIGNAL);
  if (status === 401) return new AppError('Please sign in again.', { signedOut: true });
  if (error.statusCode === '403') return new AppError('You can no longer change this photo. Ask the convenor.', { refused: true });
  if (error.code === 'P0001') return new AppError(error.message, { refused: true });
  return new AppError('Something went wrong. Please try again. If it keeps happening, tell the convenor.');
}

// The address, version and fingerprint are on the preload link in index.html.
function loadLibrary() {
  const { href, integrity } = document.getElementById('supabase-library');
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    Object.assign(script, { src: href, integrity, crossOrigin: 'anonymous' });
    script.onload = resolve;
    script.onerror = () => { script.remove(); reject(new AppError(NO_SIGNAL)); };
    document.head.append(script);
  });
}

function fetchWithTimeout(url, options = {}) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), String(url).includes('/storage/v1/') ? TIMEOUT_PHOTO : TIMEOUT);
  options.signal?.addEventListener('abort', () => stop.abort());
  return fetch(url, { ...options, signal: stop.signal }).finally(() => clearTimeout(timer));
}
