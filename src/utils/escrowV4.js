/**
 * Escrow v4: the escrow of a trade on a Buy Offer.
 *
 *   internal key  MuSig2(buyer, seller)
 *   leaf "buyer"  OP_HASH160 <h(sellerSecret)> OP_EQUALVERIFY <buyer>  OP_CHECKSIG
 *   leaf "seller" OP_HASH160 <h(buyerSecret)>  OP_EQUALVERIFY <seller> OP_CHECKSIG
 *
 * The web never signs for the escrow: the phone holds the keys. The web only
 * needs what can be made from public keys:
 *   - the Buy Offer key and the seller's escrow key, derived from multisigXpub;
 *   - the dispute secret, encrypted to Peach and PGP-signed;
 *   - the seller's MuSig2 nonce, whose secret part is PGP-encrypted to our own
 *     key only. The phone decrypts it when it signs the release;
 *   - the escrow address, rebuilt to check the one the server gives us.
 *
 * Mirrors peach-app/src/utils/escrowV4/{escrowV4,escrowSecret,sellerNonce}.ts.
 */
import { p2tr, Script, NETWORK, TEST_NETWORK } from "@scure/btc-signer";
import { keyAggExport, keyAggregate, nonceGen, sortKeys } from "@scure/btc-signer/musig2.js";
import {
  derivePublicKeyArmored,
  encryptForPublicKey,
  signPGPMessage,
} from "./pgp.js";

export const ESCROW_V4_VERSION = 4;
const SECRET_BYTES = 20;
const SESSION_ID_BYTES = 32;
const REGTEST_NETWORK = { ...TEST_NETWORK, bech32: "bcrt" };

export const isEscrowV4 = (offerOrContract) =>
  Number(offerOrContract?.escrowVersion) === ESCROW_V4_VERSION;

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
 * @param {{ buyerPublicKey: string, sellerPublicKey: string, buyerSecretHash: string, sellerSecretHash: string }} keys
 * @param {object} [network] - @scure/btc-signer network, mainnet by default
 * @returns {string} the P2TR address
 */
export function getEscrowV4Address(keys, network = NETWORK) {
  const buyer = fromHex(keys.buyerPublicKey);
  const seller = fromHex(keys.sellerPublicKey);
  const buyerSecretHash = fromHex(keys.buyerSecretHash);
  const sellerSecretHash = fromHex(keys.sellerSecretHash);
  if (
    buyer.length !== 33 ||
    seller.length !== 33 ||
    buyerSecretHash.length !== SECRET_BYTES ||
    sellerSecretHash.length !== SECRET_BYTES
  )
    throw new Error("INVALID_ESCROW_V4");

  const internalPubKey = keyAggExport(keyAggregate(sortKeys([buyer, seller])));
  const payment = p2tr(
    internalPubKey,
    [{ script: leafScript(sellerSecretHash, buyer) }, { script: leafScript(buyerSecretHash, seller) }],
    network,
    true,
  );
  if (!payment.address) throw new Error("INVALID_ESCROW_V4");
  return payment.address;
}

/**
 * The escrow the server told us about is really MuSig2 of the two traders plus
 * the two hashlocked leaves, with our own key in our own place. Has to pass
 * before the seller funds, the buyer pays, or anyone signs.
 * Throws MISSING_DATA, ESCROW_KEY_MISMATCH, INVALID_ESCROW_V4 or
 * ESCROW_ADDRESS_MISMATCH.
 *
 * @param {{ escrow?: string, escrowV4?: object }} contract - GET /contract/:id
 * @param {"buyer"|"seller"} role
 * @param {string} ownPublicKey - hex, derived from multisigXpub
 */
export function verifyEscrowV4(contract, role, ownPublicKey) {
  const keys = contract?.escrowV4;
  if (!keys || !contract.escrow) throw new Error("MISSING_DATA");
  const ownKey = role === "buyer" ? keys.buyerPublicKey : keys.sellerPublicKey;
  if (ownKey !== ownPublicKey) throw new Error("ESCROW_KEY_MISMATCH");
  if (keys.buyerPublicKey === keys.sellerPublicKey) throw new Error("INVALID_ESCROW_V4");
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

/**
 * The seller's MuSig2 nonce, made when sending the trade request (BIP-327:
 * secret = k1 || k2 || publicKey, 97 bytes; public = k1·G || k2·G, 66 bytes).
 * The public nonce goes to Peach in the clear, the secret one encrypted to our
 * own PGP key only, so that the phone can get it back when it signs.
 * @param {string} escrowPublicKey - hex, the seller's escrow v4 key
 * @param {string} pgpPrivKey - our armored PGP private key
 */
export async function createSellerNonce(escrowPublicKey, pgpPrivKey) {
  const nonce = nonceGen(fromHex(escrowPublicKey), undefined, undefined, undefined, undefined, randomBytes(SESSION_ID_BYTES));
  const ownPgpPublicKey = await derivePublicKeyArmored(pgpPrivKey);
  const musigSecretNonceEncrypted = await encryptForPublicKey(toHex(nonce.secret), ownPgpPublicKey);
  nonce.secret.fill(0);
  if (!musigSecretNonceEncrypted) throw new Error("Could not prepare the escrow nonce");
  return { musigPublicNonce: toHex(nonce.public), musigSecretNonceEncrypted };
}
