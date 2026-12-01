/**
 * A republished (revived) sell offer keeps the escrow, and with it the escrow
 * key index, of the ORIGINAL offer: its `oldOfferId`. The server sets
 * oldOfferId, so it is only trusted when the seller PGP-signed
 * "<oldOfferId>-<sellOfferId>" (POST /v069/sellOffer/:id/oldOfferIdSignature).
 * Without that, the server could point oldOfferId at another funded offer of
 * the seller and get that escrow signed away by mobile.
 *
 * - submitOldOfferIdSignature: after a revive, signs the new offer's
 *   oldOfferId, but only when it equals the original offer as we know it.
 * - isValidOldOfferIdDeclaration: checks an offer's declaration against the
 *   user's own PGP keys (proven ones only, plus the one we hold).
 *
 * Mirrors mobile's submitOldOfferIdSignature.ts, isValidOldOfferIdDeclaration.ts
 * and useRepublishOffer's declareOldOfferId.
 */
import { derivePublicKeyArmored, signPGPMessage } from "./pgp.js";
import { fetchWithSessionCheck } from "./sessionGuard.js";
import { getProvenPgpPublicKeys, isSignedByAnyKey } from "./pgpKeyProof.js";

const MAX_RETRIES = 5;
const RETRY_INTERVAL = 1000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Must match the server: "<oldOfferId>-<sellOfferId>". */
export function getOldOfferIdDeclarationMessage(oldOfferId, sellOfferId) {
  return `${oldOfferId}-${sellOfferId}`;
}

/**
 * The user's own PGP public keys that may have signed a declaration: the one
 * derived from the private key we hold, plus every key on the user's profile
 * with a valid ownership proof by our Peach ID (keys of other devices, or
 * rotated ones). Never throws.
 */
export async function getOwnPgpPublicKeys(auth = window.__PEACH_AUTH__) {
  const keys = [];
  if (auth?.pgpPrivKey) {
    try {
      const own = await derivePublicKeyArmored(auth.pgpPrivKey);
      if (own) keys.push(own);
    } catch {}
  }
  if (auth?.peachId && auth?.baseUrl) {
    try {
      const res = await fetchWithSessionCheck(`${auth.baseUrl}/user/${auth.peachId}`, {
        headers: { Authorization: `Bearer ${auth.token}` },
      });
      const user = res.ok ? await res.json().catch(() => null) : null;
      keys.push(
        ...getProvenPgpPublicKeys({ userId: auth.peachId, pgpPublicKeys: user?.pgpPublicKeys }),
      );
    } catch {}
  }
  return [...new Set(keys)];
}

/**
 * True for an offer that was never republished (no oldOfferId), or when
 * `oldOfferIdSignature` is a valid signature over "<oldOfferId>-<id>" by one
 * of `ownPgpPublicKeys`. A missing signature is invalid.
 * Only enforced when the server sets validateOldOfferIdSignature to `true`
 * (it comes alongside oldOfferIdSignature): otherwise true. Never throws.
 *
 * @param {object} p
 * @param {string|number} p.id - the offer id as WE know it, not as the server echoes it
 * @param {string|number} [p.oldOfferId]
 * @param {string|null} [p.oldOfferIdSignature]
 * @param {boolean} [p.validateOldOfferIdSignature]
 * @param {string[]} p.ownPgpPublicKeys - see getOwnPgpPublicKeys
 */
export async function isValidOldOfferIdDeclaration({
  id,
  oldOfferId,
  oldOfferIdSignature,
  validateOldOfferIdSignature,
  ownPgpPublicKeys,
}) {
  if (validateOldOfferIdSignature !== true) return true;
  if (!oldOfferId) return true;
  if (!oldOfferIdSignature) return false;
  return isSignedByAnyKey(
    getOldOfferIdDeclarationMessage(String(oldOfferId), String(id)),
    oldOfferIdSignature,
    ownPgpPublicKeys,
  );
}

/**
 * GET /v1/offer/:id/details (owner only, also serves offline offers and
 * carries oldOfferId + oldOfferIdSignature). Null unless it is the sell offer
 * asked for.
 */
async function getOwnSellOfferDetails(sellOfferId, auth) {
  const res = await fetchWithSessionCheck(`${auth.baseUrl}/offer/${sellOfferId}/details`, {
    headers: { Authorization: `Bearer ${auth.token}` },
  });
  const offer = res.ok ? await res.json().catch(() => null) : null;
  if (!offer) throw new Error(`offer not loaded: HTTP ${res.status}`);
  if (offer.type !== "ask" || String(offer.id) !== String(sellOfferId)) {
    console.error("[OldOfferIdSignature] server returned another offer", sellOfferId, offer.id);
    return null;
  }
  return offer;
}

/**
 * After reviving `republishedOfferId` into `newOfferId`: works out which
 * offer the new one must point to (the republished one, or, if that was itself
 * a revival with a valid declaration, its own original) and signs exactly
 * that. Never throws: resolves to whether the signature is stored.
 */
export async function declareOldOfferId(republishedOfferId, newOfferId) {
  const auth = window.__PEACH_AUTH__;
  if (!auth?.token || !auth?.pgpPrivKey) return false;
  try {
    const republished = await getOwnSellOfferDetails(String(republishedOfferId), auth);
    if (!republished) return false;
    const { oldOfferId, oldOfferIdSignature, validateOldOfferIdSignature } = republished;
    const isValid = await isValidOldOfferIdDeclaration({
      id: republishedOfferId,
      oldOfferId,
      oldOfferIdSignature,
      validateOldOfferIdSignature,
      ownPgpPublicKeys:
        validateOldOfferIdSignature === true && oldOfferId
          ? await getOwnPgpPublicKeys(auth)
          : [],
    });
    if (!isValid) {
      console.error(
        "[OldOfferIdSignature] republished offer has no valid oldOfferId declaration",
        republishedOfferId,
      );
      return false;
    }
    return submitOldOfferIdSignature(newOfferId, String(oldOfferId || republishedOfferId));
  } catch (e) {
    console.error("[OldOfferIdSignature] declaration failed", republishedOfferId, e);
    return false;
  }
}

/**
 * Signs the new offer's oldOfferId, only when it equals `expectedOldOfferId`
 * (the original offer as we know it): that signature is what later lets the
 * original offer's escrow key be used, so a wrong oldOfferId from the server
 * must never get signed.
 * Tries once plus MAX_RETRIES retries, RETRY_INTERVAL apart. Each attempt
 * re-reads the offer, so a failed GET is retried too.
 * Never throws: resolves to whether the signature is stored.
 */
export async function submitOldOfferIdSignature(newOfferId, expectedOldOfferId) {
  const sellOfferId = String(newOfferId);
  const auth = window.__PEACH_AUTH__;
  if (!auth?.token || !auth?.pgpPrivKey) {
    console.error(`[OldOfferIdSignature] offer ${sellOfferId}: not logged in`);
    return false;
  }
  const v069Base = auth.baseUrl.replace(/\/v1$/, "/v069");
  const authHeader = { Authorization: `Bearer ${auth.token}` };

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    if (attempt > 0) await sleep(RETRY_INTERVAL);
    const label = `(attempt ${attempt + 1}/${MAX_RETRIES + 1}) offer ${sellOfferId}`;
    let message;
    try {
      // the same source the release check reads oldOfferId from
      const sellOffer = await getOwnSellOfferDetails(sellOfferId, auth);
      // not the sell offer asked for: retrying won't change that
      if (!sellOffer) return false;
      if (sellOffer.oldOfferIdSignature) return true;
      if (!sellOffer.oldOfferId) {
        // nothing to declare: retrying won't change that
        console.error(`[OldOfferIdSignature] ${label}: offer has no oldOfferId`);
        return false;
      }
      if (String(sellOffer.oldOfferId) !== String(expectedOldOfferId)) {
        // never sign it: retrying won't change that either
        console.error(
          `[OldOfferIdSignature] ${label}: unexpected oldOfferId`,
          `server: ${sellOffer.oldOfferId}`,
          `expected: ${expectedOldOfferId}`,
        );
        return false;
      }

      message = getOldOfferIdDeclarationMessage(String(sellOffer.oldOfferId), sellOfferId);
      const oldOfferIdSignature = await signPGPMessage(message, auth.pgpPrivKey);
      if (!oldOfferIdSignature) throw new Error("PGP signing failed");

      const res = await fetchWithSessionCheck(`${v069Base}/sellOffer/${sellOfferId}/oldOfferIdSignature`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeader },
        body: JSON.stringify({ oldOfferIdSignature }),
      });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.success) return true;
      console.error(
        `[OldOfferIdSignature] rejected ${label}`,
        `server: ${res.status} ${JSON.stringify(body)}`,
        `signed: "${message}"`,
      );
    } catch (e) {
      console.error(`[OldOfferIdSignature] failed ${label}`, message ? `signed: "${message}"` : "", e);
    }
  }
  return false;
}
