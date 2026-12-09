/**
 * Publishing a Buy Offer (escrow v4) takes three requests:
 *   1. POST /v069/buyOffer with `version: 3`: the offer exists, hidden;
 *   2. POST /v069/buyOffer/:id/publicKey with the Buy Offer key and the
 *      buyer's dispute secret: the offer becomes public;
 *   3. POST /v069/buyOffer/:id/instantTradeSignature: the instant trade
 *      declaration, without which the offer can't be traded.
 *
 * The web does 2 and 3 itself: the key comes from multisigXpub (no proof of
 * ownership is needed), the secret is made and encrypted with the PGP keys the
 * web already holds. Nothing goes through the phone.
 */
import { deriveBuyOfferPubKey } from "./escrow.js";
import { createEscrowSecret } from "./escrowV4.js";
import { fetchWithSessionCheck } from "./sessionGuard.js";
import { getPeachPgpPublicKey } from "./escrowV4TradeRequest.js";
import {
  isInstantTradeBuyOffer,
  submitBuyOfferInstantTradeSignature,
} from "./instantTradeSignature.js";

export const BUY_OFFER_VERSION = 3;
const ALREADY_SUBMITTED = "Public key already submitted";

const v069Url = (auth, path) => `${auth.baseUrl.replace(/\/v1$/, "/v069")}${path}`;

/**
 * Step 2. Resolves when the offer has its key, also when an earlier attempt
 * already set it. Throws otherwise.
 */
export async function submitBuyOfferPublicKey(auth, buyOfferId) {
  if (!auth?.multisigXpub) throw new Error("Wallet keys unavailable: log in again from the app");
  const publicKey = deriveBuyOfferPubKey(auth.multisigXpub, buyOfferId);
  const secret = await createEscrowSecret(await getPeachPgpPublicKey(auth), auth.pgpPrivKey);
  const res = await fetchWithSessionCheck(v069Url(auth, `/buyOffer/${buyOfferId}/publicKey`), {
    method: "POST",
    headers: { Authorization: `Bearer ${auth.token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ publicKey, ...secret }),
  });
  if (res.ok) return;
  const body = await res.json().catch(() => null);
  if (body?.error === ALREADY_SUBMITTED) return;
  throw new Error(body?.error || `Could not publish buy offer ${buyOfferId} (${res.status})`);
}

/**
 * Steps 2 and 3 for an offer created by POST /v069/buyOffer. The key step is
 * retried a few times; the declaration retries on its own.
 * @param {object} auth - window.__PEACH_AUTH__
 * @param {{ id: string|number, instantTradeCriteria?: object|null, publicKey?: string|null, instantTradeSignature?: string|null }} offer
 * @returns {Promise<boolean>} whether the offer is public and declared
 */
export async function finishBuyOfferPublishing(auth, offer, { attempts = 3 } = {}) {
  const id = String(offer.id);
  if (!offer.publicKey) {
    let lastError;
    for (let i = 0; i < attempts; i++) {
      try {
        await submitBuyOfferPublicKey(auth, id);
        lastError = null;
        break;
      } catch (e) {
        lastError = e;
        await new Promise((r) => setTimeout(r, 1000));
      }
    }
    if (lastError) {
      console.error(`[BuyOfferPublish] buy offer ${id}: key not submitted`, lastError);
      return false;
    }
  }
  if (offer.instantTradeSignature) return true;
  return submitBuyOfferInstantTradeSignature({
    id,
    isInstantTrade: isInstantTradeBuyOffer(offer),
  });
}

/**
 * Own Buy Offers left half-published (no key, or no declaration), as listed
 * by GET /v069/buyOffer?ownOffers=true. `instantTradeSignature` absent means
 * a server without declarations: only `null` counts as missing.
 */
export const needsFinishPublishing = (offer) =>
  offer?.id != null &&
  (offer.publicKey === null || offer.instantTradeSignature === null);

// offers already handled in this page session: one try each, the next one on
// a reload
const backfilled = new Set();

/**
 * Finishes publishing the user's own Buy Offers that were left without a key
 * or declaration (an interrupted creation, a failed retry). Fire and forget.
 * @param {object} auth
 * @param {object[]} ownBuyOffers - GET /v069/buyOffer?ownOffers=true
 */
export function finishHalfPublishedBuyOffers(auth, ownBuyOffers) {
  if (!auth?.token || !auth?.multisigXpub) return;
  (ownBuyOffers ?? []).filter(needsFinishPublishing).forEach((offer) => {
    const id = String(offer.id);
    if (backfilled.has(id)) return;
    backfilled.add(id);
    finishBuyOfferPublishing(auth, offer).catch((e) =>
      console.error(`[BuyOfferPublish] buy offer ${id}: backfill failed`, e),
    );
  });
}
