/**
 * Trades on a non-VIP Sell Offer (escrowVersion 5): the seller's coins wait in
 * the offer's own escrow, and the seller's phone moves them into an escrow v4
 * made for the trade when it starts. See the server's
 * docs/SELL_OFFER_ESCROW_V4_CLIENT_INTEGRATION.md.
 *
 * Mirrors peach-app/src/utils/offer/getSellOfferTradeEscrowV4BuyerData.ts.
 */
import { deriveSellOfferTradeBuyerPubKey } from "./escrow.js";
import { createEscrowSecret, ESCROW_V4_VERSION, isPreTradeEscrowOffer } from "./escrowV4.js";
import { getPeachPgpPublicKey } from "./peachPgpPublicKey.js";

/**
 * The buyer's half of the escrow v4, sent with a trade request or an instant
 * trade to a non-VIP Sell Offer: our key for this Sell Offer (derived from
 * multisigXpub) and a fresh dispute secret. Empty for any other Sell Offer,
 * which refuses these fields.
 * @param {object} auth - window.__PEACH_AUTH__
 * @param {{ id: string|number, escrowVersion?: number }} sellOffer
 * @returns {Promise<object>} the fields to spread into the request body
 */
export async function getSellOfferTradeEscrowV4BuyerData(auth, sellOffer) {
  if (!isPreTradeEscrowOffer(sellOffer)) return {};
  if (!auth?.multisigXpub) throw new Error("Wallet keys unavailable: log in again from the app");
  const publicKey = deriveSellOfferTradeBuyerPubKey(auth.multisigXpub, sellOffer.id);
  const secret = await createEscrowSecret(await getPeachPgpPublicKey(auth), auth.pgpPrivKey);
  return { escrowVersion: ESCROW_V4_VERSION, publicKey, ...secret };
}
