/**
 * Everything a seller adds to a trade request or instant trade on a Buy Offer
 * for escrow v4: the escrow key (derived from multisigXpub, no proof of
 * ownership needed), the dispute secret and the MuSig2 nonce. The phone signs
 * the release later with the key and the nonce; the web never needs either
 * private part. Mirrors peach-app/src/utils/escrowV4/escrowV4TradeRequestFields.ts.
 */
import { deriveEscrowV4SellerPubKey } from "./escrow.js";
import { ESCROW_V4_VERSION, createEscrowSecret, createSellerNonce } from "./escrowV4.js";
import { fetchWithSessionCheck } from "./sessionGuard.js";

let peachPgpPublicKey = null;
async function getPeachPgpPublicKey(auth) {
  if (peachPgpPublicKey) return peachPgpPublicKey;
  const res = await fetchWithSessionCheck(`${auth.baseUrl}/info`, {
    headers: { Authorization: `Bearer ${auth.token}` },
  });
  const info = await res.json().catch(() => null);
  peachPgpPublicKey = info?.peach?.pgpPublicKey ?? null;
  if (!peachPgpPublicKey) throw new Error("Peach PGP key unavailable");
  return peachPgpPublicKey;
}
export { getPeachPgpPublicKey };

/**
 * @param {object} auth - window.__PEACH_AUTH__
 * @param {string|number} buyOfferId
 */
export async function getEscrowV4TradeRequestFields(auth, buyOfferId) {
  if (!auth?.multisigXpub) throw new Error("Wallet keys unavailable: log in again from the app");
  const escrowPublicKey = deriveEscrowV4SellerPubKey(auth.multisigXpub, buyOfferId);
  const [secret, nonce] = await Promise.all([
    createEscrowSecret(await getPeachPgpPublicKey(auth), auth.pgpPrivKey),
    createSellerNonce(escrowPublicKey, auth.pgpPrivKey),
  ]);
  return { escrowVersion: ESCROW_V4_VERSION, escrowPublicKey, ...secret, ...nonce };
}
