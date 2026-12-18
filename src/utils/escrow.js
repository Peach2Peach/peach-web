import { HDKey } from "@scure/bip32";
import { p2wpkh } from "@scure/btc-signer";
import { NETWORK, TEST_NETWORK } from "@scure/btc-signer/utils.js";

const REGTEST_NETWORK = { ...TEST_NETWORK, bech32: "bcrt" };

// BIP32 version bytes — needed so HDKey accepts both xpub (mainnet) and tpub (testnet/regtest)
const MAINNET_VERSIONS = { private: 0x0488ADE4, public: 0x0488B21E };
const TESTNET_VERSIONS = { private: 0x04358394, public: 0x043587CF };

function getVersions(key) {
  return key.startsWith("tpub") ? TESTNET_VERSIONS : MAINNET_VERSIONS;
}

function toHex(bytes) {
  return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Detect network from xpub prefix.
 * xpub = mainnet, tpub = testnet/regtest
 */
function getNetwork(key) {
  return key.startsWith("tpub") ? REGTEST_NETWORK : NETWORK;
}

/**
 * Derive the escrow public key for a sell offer.
 *
 * Path: m/84'/{coin}'/0'/55'/3/{offerId}  (version 2 — non-hardened last two levels)
 * The multisigXpub is at depth m/84'/{coin}'/0'/55', so we derive /3/{offerId} from it.
 *
 * @param {string} multisigXpub  Base58-encoded extended public key (multisigXpub or tpub)
 * @param {number} offerId  Numeric offer ID from the server
 * @returns {string} Compressed public key as hex (33 bytes)
 */
export function deriveEscrowPubKey(multisigXpub, offerId) {
  console.log("[Escrow] deriveEscrowPubKey inputs:", {
    multisigXpub: multisigXpub.slice(0, 20) + "…",
    offerId,
    path: `/3/${offerId}`,
  });
  const node = HDKey.fromExtendedKey(multisigXpub, getVersions(multisigXpub));
  const child = node.deriveChild(3).deriveChild(offerId);
  const pubKeyHex = toHex(child.publicKey);
  console.log("[Escrow] deriveEscrowPubKey result:", {
    pubKeyHex,
    fullPath: `m/84'/{coin}'/0'/55'/3/${offerId}`,
  });
  return pubKeyHex;
}

/**
 * Derive the Buy Offer public key (escrow v4, buyer side).
 *
 * Path: m/84'/{coin}'/0'/55'/4/{buyOfferId}, as in the app's getBuyOfferWallet.
 *
 * @param {string} multisigXpub
 * @param {number|string} buyOfferId
 * @returns {string} Compressed public key as hex (33 bytes)
 */
export function deriveBuyOfferPubKey(multisigXpub, buyOfferId) {
  const node = HDKey.fromExtendedKey(multisigXpub, getVersions(multisigXpub));
  return toHex(node.deriveChild(4).deriveChild(Number(buyOfferId)).publicKey);
}

/**
 * Derive the buyer's key of a trade on a non-VIP Sell Offer (escrow v4).
 *
 * Path: m/84'/{coin}'/0'/55'/11/{sellOfferId}, as in the app's
 * getSellOfferTradeBuyerWallet. Not the Buy Offer path: Sell Offer and Buy
 * Offer ids overlap.
 *
 * @param {string} multisigXpub
 * @param {number|string} sellOfferId - the non-VIP Sell Offer's id
 * @returns {string} Compressed public key as hex (33 bytes)
 */
export function deriveSellOfferTradeBuyerPubKey(multisigXpub, sellOfferId) {
  const id = Number(sellOfferId);
  if (!Number.isInteger(id) || id <= 0) throw new Error("MISSING_DATA");
  const node = HDKey.fromExtendedKey(multisigXpub, getVersions(multisigXpub));
  return toHex(node.deriveChild(11).deriveChild(id).publicKey);
}

/**
 * Our own key in an escrow v4 contract, as buyer: the key for the non-VIP
 * Sell Offer the trade comes from, or the Buy Offer key. The seller's escrow
 * keys are fully hardened, so only the phone can derive them.
 * @param {string} multisigXpub
 * @param {{ buyOffer69Id?: number|string, escrowV4?: { originSellOfferId?: number } }} contract
 */
export function deriveBuyerEscrowV4PubKey(multisigXpub, contract) {
  const originSellOfferId = contract?.escrowV4?.originSellOfferId;
  if (originSellOfferId != null) return deriveSellOfferTradeBuyerPubKey(multisigXpub, originSellOfferId);
  if (contract?.buyOffer69Id == null) throw new Error("MISSING_DATA");
  return deriveBuyOfferPubKey(multisigXpub, contract.buyOffer69Id);
}

/**
 * Derive a return (refund) address for a sell offer.
 *
 * Path: m/84'/{coin}'/0'/1/{index}  (non-hardened — derivable from xpub)
 * Returns a native segwit (P2WPKH) address: bc1q... (mainnet) or bcrt1q... (regtest)
 *
 * Uses the original xpub (auth.xpub), NOT the multisigXpub.
 *
 * @param {string} xpub  Base58-encoded extended public key (the original xpub, not multisigXpub)
 * @param {number} index  Address index (from server — incremented per offer to avoid reuse)
 * @returns {string} P2WPKH bech32 address
 */
/**
 * Derive a release (payout) address for a buy trade.
 *
 * Path: m/84'/{coin}'/0'/0/{index}  (non-hardened — derivable from xpub)
 * Returns a native segwit (P2WPKH) address: bc1q... (mainnet) or bcrt1q... (regtest)
 *
 * Uses the original xpub (auth.xpub), NOT the multisigXpub.
 * This is the external/receive chain (/0/) — where purchased sats are sent.
 *
 * @param {string} xpub  Base58-encoded extended public key (the original xpub, not multisigXpub)
 * @param {number} index  Address index (incremented per use to avoid reuse)
 * @returns {string} P2WPKH bech32 address
 */
export function deriveReleaseAddress(xpub, index) {
  const network = getNetwork(xpub);
  const node = HDKey.fromExtendedKey(xpub, getVersions(xpub));
  const child = node.deriveChild(0).deriveChild(index);
  const address = p2wpkh(child.publicKey, network).address;
  console.log("[Escrow] deriveReleaseAddress result:", {
    address,
    fullPath: `m/84'/{coin}'/0'/0/${index}`,
  });
  return address;
}

export function deriveReturnAddress(xpub, index) {
  console.log("[Escrow] deriveReturnAddress inputs:", {
    xpub: xpub.slice(0, 20) + "…",
    index,
    path: `/1/${index}`,
  });
  const network = getNetwork(xpub);
  const node = HDKey.fromExtendedKey(xpub, getVersions(xpub));
  const child = node.deriveChild(1).deriveChild(index);
  const address = p2wpkh(child.publicKey, network).address;
  console.log("[Escrow] deriveReturnAddress result:", {
    address,
    fullPath: `m/84'/{coin}'/0'/1/${index}`,
  });
  return address;
}

// Returns true iff `address` matches any deriveReturnAddress(xpub, i) for i in [0, maxIndex).
// Used to tell whether a sell offer's refund address belongs to the Peach Wallet.
export function isReturnAddressFromXpub(xpub, address, maxIndex = 100) {
  if (!xpub || !address) return false;
  try {
    const network = getNetwork(xpub);
    const node = HDKey.fromExtendedKey(xpub, getVersions(xpub));
    const branch = node.deriveChild(1);
    for (let i = 0; i < maxIndex; i++) {
      const child = branch.deriveChild(i);
      if (p2wpkh(child.publicKey, network).address === address) return true;
    }
    return false;
  } catch {
    return false;
  }
}
