/**
 * Peach's own PGP public key (GET /v1/info), which escrow v4 dispute secrets
 * are encrypted to. Cached for the session.
 */
import { fetchWithSessionCheck } from "./sessionGuard.js";

let peachPgpPublicKey = null;

/** @param {object} auth - window.__PEACH_AUTH__ */
export async function getPeachPgpPublicKey(auth) {
  if (peachPgpPublicKey) return peachPgpPublicKey;
  const res = await fetchWithSessionCheck(`${auth.baseUrl}/info`, {
    headers: { Authorization: `Bearer ${auth.token}` },
  });
  const info = await res.json().catch(() => null);
  peachPgpPublicKey = info?.peach?.pgpPublicKey ?? null;
  if (!peachPgpPublicKey) throw new Error("Peach PGP key unavailable");
  return peachPgpPublicKey;
}
