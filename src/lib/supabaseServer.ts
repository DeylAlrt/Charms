import { SUPABASE_URL } from './supabaseConfig';

/**
 * Requests to Supabase with SUPABASE_SECRET_KEY (server only). That key can do
 * anything in the database and storage, so it must never reach a browser or the repo.
 */

function secretKey(): string {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error('SUPABASE_SECRET_KEY is not set in the environment.');
  return key;
}

/** Headers for the secret key, with a JSON body. */
export function secretHeaders(): Record<string, string> {
  const key = secretKey();
  // New-style keys (sb_secret_…) go in `apikey` only; an old service_role key also needs Authorization.
  return key.startsWith('sb_')
    ? { apikey: key, 'Content-Type': 'application/json' }
    : { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
}

/**
 * A request to Supabase (`path` after the project URL, e.g. "/rest/v1/products?…").
 * Returns the parsed answer; throws if Supabase refuses.
 */
export async function supabase<T = unknown>(path: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}${path}`, {
    method: init.method ?? 'GET',
    headers: { ...secretHeaders(), ...init.headers },
    body: init.body === undefined ? undefined : init.body instanceof Uint8Array ? init.body as BodyInit : JSON.stringify(init.body),
    cache: 'no-store',
    signal: AbortSignal.timeout(20000),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Supabase ${init.method ?? 'GET'} ${path.split('?')[0]} failed (${res.status}): ${text}`);
  return (text ? JSON.parse(text) : null) as T;
}
