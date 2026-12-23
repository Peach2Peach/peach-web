/**
 * Escrow v4: the escrow of a trade on a Buy Offer, or on a non-VIP Sell Offer.
 *
 *   internal key  MuSig2(buyer, seller)
 *   leaf "buyer"  OP_HASH160 <h(sellerSecret)> OP_EQUALVERIFY <buyer>  OP_CHECKSIG
 *   leaf "seller" OP_HASH160 <h(buyerSecret)>  OP_EQUALVERIFY <sellerLeaf> OP_CHECKSIG
 *
 * The seller has two keys, one for MuSig2 and one for the seller leaf (refund).
 *
 * The web never signs for the escrow and never makes the seller's part of it:
 * the phone holds the keys and makes the seller's MuSig2 nonce. The web only
 * needs what can be made from public data:
 *   - the Buy Offer key, derived from multisigXpub (the seller's escrow keys are
 *     fully hardened: only the phone can derive it);
 *   - the buyer's dispute secret, encrypted to Peach and PGP-signed;
 *   - the escrow address, rebuilt to check the one the server gives us;
 *   - the seller's Peach ID signature over the seller's escrow data.
 *
 * Mirrors peach-app/src/utils/escrowV4/{escrowV4,escrowV4Messages,escrowSecret}.ts.
 */
import { p2tr, Script, NETWORK, TEST_NETWORK } from "@scure/btc-signer";
import { keyAggExport, keyAggregate, sortKeys } from "@scure/btc-signer/musig2.js";
import { encryptForPublicKey, signPGPMessage } from "./pgp.js";
import { isValidPeachUserSignature } from "./pgpKeyProof.js";

export const ESCROW_V4_VERSION = 4;
/** a non-VIP Sell Offer: its escrow is moved into an escrow v4 when a trade starts */
export const PRE_TRADE_ESCROW_VERSION = 5;
/** a VIP Sell Offer: traded on its own single-sig escrow, which only the seller controls */
export const VIP_SELL_OFFER_ESCROW_VERSION = 2;
const SECRET_BYTES = 20;
const REGTEST_NETWORK = { ...TEST_NETWORK, bech32: "bcrt" };

export const isEscrowV4 = (offerOrContract) =>
  Number(offerOrContract?.escrowVersion) === ESCROW_V4_VERSION;

/** a non-VIP Sell Offer (escrowVersion 5) */
export const isPreTradeEscrowOffer = (offer) =>
  Number(offer?.escrowVersion) === PRE_TRADE_ESCROW_VERSION;

/** a VIP Sell Offer (escrowVersion 2) */
export const isVipSellOffer = (offer) =>
  Number(offer?.escrowVersion) === VIP_SELL_OFFER_ESCROW_VERSION;

/**
 * The non-VIP Sell Offer an escrow v4 contract comes from, if any. The keys of
 * both traders are derived from its id.
 * @returns {number|undefined}
 */
export const getOriginSellOfferId = (contract) => {
  const id = contract?.escrowV4?.originSellOfferId;
  return typeof id === "number" && Number.isInteger(id) && id > 0 ? id : undefined;
};

/** an escrow v4 contract that comes from a non-VIP Sell Offer */
export const isEscrowV4SellOfferContract = (contract) =>
  isEscrowV4(contract) && getOriginSellOfferId(contract) !== undefined;

/**
 * On a trade on a non-VIP Sell Offer, the Origin Sell Offer while its coins
 * are still in its own escrow (the seller's phone didn't move them yet): that
 * is the escrow to refund when the trade is canceled.
 * @returns {number|undefined}
 */
export const getUnmovedOriginSellOfferId = (contract) =>
  isEscrowV4SellOfferContract(contract) && !contract.escrowV4.moveTxId
    ? getOriginSellOfferId(contract)
    : undefined;

const toHex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
const fromHex = (hex) => {
  if (typeof hex !== "string" || hex.length % 2 || /[^0-9a-f]/i.test(hex))
    throw new Error("INVALID_ESCROW_V4");
  return Uint8Array.from(hex.match(/../g) ?? [], (b) => parseInt(b, 16));
};
const randomBytes = (n) => crypto.getRandomValues(new Uint8Array(n));

/** the network of an address, from its bech32 prefix */
const networkOf = (address) => {
  if (address?.startsWith("bcrt1")) return REGTEST_NETWORK;
  if (address?.startsWith("tb1")) return TEST_NETWORK;
  return NETWORK;
};

const leafScript = (secretHash, publicKey) =>
  Script.encode(["HASH160", secretHash, "EQUALVERIFY", publicKey.subarray(1), "CHECKSIG"]);

/**
 * Rebuilds the escrow v4 address from its public parts, exactly as the server
 * and the app do.
 * @param {{ buyerPublicKey: string, sellerPublicKey: string, sellerLeafPublicKey: string, buyerSecretHash: string, sellerSecretHash: string }} keys
 * @param {object} [network] - @scure/btc-signer network, mainnet by default
 * @returns {string} the P2TR address
 */
export function getEscrowV4Address(keys, network = NETWORK) {
  const buyer = fromHex(keys.buyerPublicKey);
  const seller = fromHex(keys.sellerPublicKey);
  const sellerLeaf = fromHex(keys.sellerLeafPublicKey);
  const buyerSecretHash = fromHex(keys.buyerSecretHash);
  const sellerSecretHash = fromHex(keys.sellerSecretHash);
  if (
    buyer.length !== 33 ||
    seller.length !== 33 ||
    sellerLeaf.length !== 33 ||
    buyerSecretHash.length !== SECRET_BYTES ||
    sellerSecretHash.length !== SECRET_BYTES
  )
    throw new Error("INVALID_ESCROW_V4");

  const internalPubKey = keyAggExport(keyAggregate(sortKeys([buyer, seller])));
  const payment = p2tr(
    internalPubKey,
    [{ script: leafScript(sellerSecretHash, buyer) }, { script: leafScript(buyerSecretHash, sellerLeaf) }],
    network,
    true,
  );
  if (!payment.address) throw new Error("INVALID_ESCROW_V4");
  return payment.address;
}

/**
 * The message the seller signs with their Peach ID key when sending the
 * seller's part of the escrow, from the phone. Key order and formatting are
 * part of the format (same as the server and the apps).
 */
export const getEscrowV4SellerDataMessage = (data) =>
  JSON.stringify({
    type: "peachEscrowV4SellerData",
    contractId: data.contractId,
    buyerId: data.buyerId,
    sellerPublicKey: data.sellerPublicKey,
    sellerLeafPublicKey: data.sellerLeafPublicKey,
    sellerPublicNonce: data.sellerPublicNonce,
    releaseFeeRate: data.releaseFeeRate,
    returnAddress: data.returnAddress,
    peachFeeAddress: data.peachFeeAddress,
  });

/**
 * The same, on a trade on a non-VIP Sell Offer: it also names the Sell Offer
 * the seller's keys come from and the move of its escrow. Same as the server
 * and the apps.
 */
export const getEscrowV4SellerDataFromSellOfferMessage = (data) =>
  JSON.stringify({
    type: "peachEscrowV4SellerDataFromSellOffer",
    contractId: data.contractId,
    buyerId: data.buyerId,
    sellerPublicKey: data.sellerPublicKey,
    sellerLeafPublicKey: data.sellerLeafPublicKey,
    sellerPublicNonce: data.sellerPublicNonce,
    releaseFeeRate: data.releaseFeeRate,
    returnAddress: data.returnAddress,
    peachFeeAddress: data.peachFeeAddress,
    originSellOfferId: data.originSellOfferId,
    moveTxId: data.moveTxId,
  });

/** true while the contract waits for the seller's phone to send the escrow data */
export const isWaitingForEscrowV4SellerData = (contract) =>
  isEscrowV4(contract) &&
  !contract?.canceled &&
  !contract?.escrow &&
  contract?.escrowV4?.sellerDataSubmitted === false;

/**
 * The escrow the server told us about is really MuSig2 of the two traders plus
 * the two hashlocked leaves, and the seller's part is exactly what the seller
 * signed with their Peach ID key (keys, nonce, return address, release fee rate,
 * Peach fee address). Has to pass before the seller funds, the buyer pays, or
 * anyone signs.
 *
 * On a trade on a non-VIP Sell Offer, the seller also signed the Sell Offer
 * the keys come from and the move of its escrow.
 *
 * As buyer, our own key must be in our own place (derived from multisigXpub).
 * As seller, we can't derive our keys here (fully hardened, phone only): our
 * own Peach ID signature over them is the proof that our phone sent them.
 *
 * Throws MISSING_DATA, ESCROW_NOT_CREATED, INVALID_SELLER_DATA_SIGNATURE,
 * ESCROW_KEY_MISMATCH, INVALID_ESCROW_V4 or ESCROW_ADDRESS_MISMATCH.
 *
 * @param {object} contract - GET /contract/:id
 * @param {"buyer"|"seller"} role
 * @param {{ ownPublicKey?: string, ownPeachId?: string }} own - the Buy Offer
 *   key (buyer) or our Peach ID (seller)
 */
export function verifyEscrowV4(contract, role, { ownPublicKey, ownPeachId } = {}) {
  const keys = contract?.escrowV4;
  if (!keys || !contract.escrow) throw new Error("MISSING_DATA");
  const {
    sellerPublicKey,
    sellerLeafPublicKey,
    sellerSecretHash,
    sellerPublicNonce,
    returnAddress,
    releaseFeeRate,
    peachFeeAddress,
    sellerDataSignature,
    moveTxId,
  } = keys;
  const originSellOfferId = getOriginSellOfferId(contract);
  const isFromSellOffer = keys.originSellOfferId !== undefined && keys.originSellOfferId !== null;
  if (isFromSellOffer && originSellOfferId === undefined) throw new Error("INVALID_ESCROW_V4");
  if (
    !keys.sellerDataSubmitted ||
    !sellerPublicKey ||
    !sellerLeafPublicKey ||
    !sellerSecretHash ||
    !sellerPublicNonce ||
    !returnAddress ||
    !releaseFeeRate ||
    !peachFeeAddress ||
    !sellerDataSignature ||
    (isFromSellOffer && !moveTxId)
  )
    throw new Error("ESCROW_NOT_CREATED");

  const buyerId = contract.buyer?.id;
  const sellerId = contract.seller?.id;
  if (!buyerId || !sellerId) throw new Error("MISSING_DATA");
  const sellerData = {
    contractId: contract.id,
    buyerId,
    sellerPublicKey,
    sellerLeafPublicKey,
    sellerPublicNonce,
    releaseFeeRate,
    returnAddress,
    peachFeeAddress,
  };
  const message = isFromSellOffer
    ? getEscrowV4SellerDataFromSellOfferMessage({ ...sellerData, originSellOfferId, moveTxId })
    : getEscrowV4SellerDataMessage(sellerData);
  if (!isValidPeachUserSignature(message, sellerId, sellerDataSignature))
    throw new Error("INVALID_SELLER_DATA_SIGNATURE");

  if (role === "buyer") {
    if (!ownPublicKey || keys.buyerPublicKey !== ownPublicKey)
      throw new Error("ESCROW_KEY_MISMATCH");
  } else if (!ownPeachId || sellerId !== ownPeachId) {
    throw new Error("ESCROW_KEY_MISMATCH");
  }
  // a leaf commits to the x-only key: compare without the parity byte
  const isLeafKey = (key) => key.slice(2) === sellerLeafPublicKey.slice(2);
  if (
    keys.buyerPublicKey === sellerPublicKey ||
    isLeafKey(sellerPublicKey) ||
    isLeafKey(keys.buyerPublicKey)
  )
    throw new Error("INVALID_ESCROW_V4");
  if (getEscrowV4Address(keys, networkOf(contract.escrow)) !== contract.escrow)
    throw new Error("ESCROW_ADDRESS_MISMATCH");
}

/**
 * A fresh dispute secret: 20 random bytes as hex, encrypted to Peach and
 * signed (detached) with our PGP key. Nobody needs it back but Peach, which
 * uses it to unlock the counterparty's dispute leaf.
 * @param {string} peachPgpPublicKey - from GET /v1/info (peach.pgpPublicKey)
 * @param {string} pgpPrivKey - our armored PGP private key
 */
export async function createEscrowSecret(peachPgpPublicKey, pgpPrivKey) {
  if (!peachPgpPublicKey) throw new Error("Peach PGP key unavailable");
  const secret = toHex(randomBytes(SECRET_BYTES));
  const [escrowSecretEncrypted, escrowSecretSignature] = await Promise.all([
    encryptForPublicKey(secret, peachPgpPublicKey),
    signPGPMessage(secret, pgpPrivKey),
  ]);
  if (!escrowSecretEncrypted || !escrowSecretSignature)
    throw new Error("Could not prepare the escrow secret");
  return { escrowSecretEncrypted, escrowSecretSignature };
}
