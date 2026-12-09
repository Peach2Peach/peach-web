/**
 * Encrypted trade details of a trade on a BUY offer: the same fields as on a
 * Sell Offer, plus `offerType: "buyOffer"`, so details written for a Buy Offer
 * can never pass as those of the Sell Offer with the same id, or the other way
 * round. The roles are swapped compared to Sell Offers:
 *   - the seller (who sends the trade request) writes them, encrypts them to
 *     the proven keys of both traders and signs them;
 *   - the buyer (the Buy Offer owner) checks and countersigns them when
 *     accepting the request;
 *   - before releasing, funding or saying the payment was made, each side
 *     checks the contract against them (verifyBuyOfferContractTradeDetails).
 *
 * Mirrors peach-app/src/views/peach069/helpers/buyOfferTradeDetails.ts and
 * src/utils/contract/verifyBuyOfferContractTradeDetails.ts.
 */
import * as openpgp from "openpgp";
import { GOPENPGP_COMPAT } from "./pgp.js";
import {
  getBuyOfferInstantTradeDeclarationMessage,
  getInstantTradeFromDeclaration,
} from "./instantTradeSignature.js";
import { getUserProvenPgpPublicKeys, isSignedByAnyKey } from "./pgpKeyProof.js";
import { InvalidTradeDetailsError } from "./tradeDetails.js";

export const BUY_OFFER_TRADE_DETAILS_TYPE = "buyOffer";

async function readUnlockedPrivateKey(armoredPrivKey) {
  let privateKey = await openpgp.readPrivateKey({ armoredKey: armoredPrivKey });
  if (!privateKey.isDecrypted()) {
    privateKey = await openpgp.decryptKey({ privateKey, passphrase: "" });
  }
  return privateKey;
}

/** JSON plaintext, in the field order the app uses. */
export function buildBuyOfferTradeDetailsPlaintext({
  buyer,
  seller,
  offerId,
  paymentMethod,
  amount,
  price,
  premium,
  currency,
}) {
  return JSON.stringify({
    offerType: BUY_OFFER_TRADE_DETAILS_TYPE,
    buyer,
    seller,
    offerId: Number(offerId),
    paymentMethod,
    amount: String(amount),
    price,
    premium,
    currency,
  });
}

/**
 * Seller side, sent with a trade request to a Buy Offer as
 * `encryptedTradeDetails` + `encryptedTradeDetailsSellerSignature`. Encrypted
 * to the buyer's proven keys and to our own key, so both traders can check
 * the contract against it later. Throws when the buyer has no proven PGP key.
 *
 * @param {object} details - see buildBuyOfferTradeDetailsPlaintext
 * @param {string[]} buyerPubKeys - the buyer's PROVEN armored PGP public keys
 * @param {string} sellerPrivKey - armored PGP private key of the logged-in seller
 */
export async function createBuyOfferTradeDetails(details, buyerPubKeys, sellerPrivKey) {
  const armoredKeys = (buyerPubKeys ?? []).filter(Boolean);
  if (armoredKeys.length === 0) throw new Error("NO_PROVEN_PGP_PUBLIC_KEY");
  const plaintext = buildBuyOfferTradeDetailsPlaintext(details);
  const [buyerKeys, signingKey] = await Promise.all([
    Promise.all(armoredKeys.map((armoredKey) => openpgp.readKey({ armoredKey }))),
    readUnlockedPrivateKey(sellerPrivKey),
  ]);
  const encryptionKeys = [...buyerKeys, signingKey.toPublic()];
  const [encryptedTradeDetails, encryptedTradeDetailsSellerSignature] = await Promise.all([
    openpgp.encrypt({
      message: await openpgp.createMessage({ text: plaintext }),
      encryptionKeys,
      config: GOPENPGP_COMPAT,
    }),
    openpgp.sign({
      message: await openpgp.createMessage({ text: plaintext }),
      signingKeys: signingKey,
      detached: true,
      config: GOPENPGP_COMPAT,
    }),
  ]);
  return { encryptedTradeDetails, encryptedTradeDetailsSellerSignature };
}

/**
 * Decrypts Buy Offer trade details and checks the given signatures (each by
 * one of the signer's PROVEN armored PGP keys, `keys`) and the fields against
 * what we expect.
 * Throws InvalidTradeDetailsError naming what did not check out.
 * @returns {Promise<string>} the verified plaintext
 */
export async function readBuyOfferTradeDetails({
  encryptedTradeDetails,
  signatures,
  expected,
  privKey,
}) {
  if (!encryptedTradeDetails || signatures.some(({ signature }) => !signature))
    throw new InvalidTradeDetailsError("trade details missing");

  let plaintext;
  try {
    const { data } = await openpgp.decrypt({
      message: await openpgp.readMessage({ armoredMessage: encryptedTradeDetails }),
      decryptionKeys: await readUnlockedPrivateKey(privKey),
    });
    plaintext = data;
  } catch {
    throw new InvalidTradeDetailsError("could not decrypt trade details");
  }

  const valid = await Promise.all(
    signatures.map(({ signature, keys }) => isSignedByAnyKey(plaintext, signature, keys)),
  );
  if (valid.includes(false)) throw new InvalidTradeDetailsError("invalid trade details signature");

  let details;
  try {
    details = JSON.parse(plaintext);
  } catch {
    throw new InvalidTradeDetailsError("trade details are not valid JSON");
  }

  const mismatches = [
    details?.offerType !== BUY_OFFER_TRADE_DETAILS_TYPE && "offerType",
    details?.buyer !== expected.buyer && "buyer",
    details?.seller !== expected.seller && "seller",
    details?.offerId !== Number(expected.offerId) && "offerId",
    details?.amount !== String(expected.amount) && "amount",
    expected.paymentMethod !== undefined &&
      details?.paymentMethod !== expected.paymentMethod &&
      "paymentMethod",
    expected.currency !== undefined && details?.currency !== expected.currency && "currency",
  ].filter(Boolean);
  if (mismatches.length)
    throw new InvalidTradeDetailsError(`trade details mismatch: ${mismatches.join(", ")}`);
  return plaintext;
}

/**
 * Buyer side, when accepting a trade request on their Buy Offer
 * (`encryptedTradeDetailsBuyerSignature`): checks the seller's trade details
 * describe this trade, then signs the same plaintext byte for byte. Never
 * countersigns details we did not agree to.
 *
 * @param {object} p
 * @param {string} [p.encryptedTradeDetails]
 * @param {string} [p.encryptedTradeDetailsSellerSignature]
 * @param {string[]} p.sellerPgpPublicKeys - the requester's PROVEN armored PGP keys
 * @param {{ buyer: string, seller: string, offerId: string|number, amount: number|string, paymentMethod: string, currency: string }} p.expected
 * @param {string} p.buyerPrivKey
 */
export async function countersignBuyOfferTradeDetails({
  encryptedTradeDetails,
  encryptedTradeDetailsSellerSignature,
  sellerPgpPublicKeys,
  expected,
  buyerPrivKey,
}) {
  const plaintext = await readBuyOfferTradeDetails({
    encryptedTradeDetails,
    signatures: [{ signature: encryptedTradeDetailsSellerSignature, keys: sellerPgpPublicKeys }],
    expected,
    privKey: buyerPrivKey,
  });
  return openpgp.sign({
    message: await openpgp.createMessage({ text: plaintext }),
    signingKeys: await readUnlockedPrivateKey(buyerPrivKey),
    detached: true,
    config: GOPENPGP_COMPAT,
  });
}

export const isBuyOfferContract = (contract) =>
  contract?.buyOffer69Id !== undefined && contract?.buyOffer69Id !== null;

/**
 * The Buy Offer twin of verifyContractTradeDetails, run by the seller before
 * releasing and by the buyer before saying the payment was made. Only
 * enforced when the server flags the contract with
 * `validateEncryptedTradeDetails`.
 *
 * The buyer (Buy Offer owner) signed whether the offer was instant trade.
 * Unless it was, the contract must carry the trade details the seller wrote and
 * the buyer countersigned, both by keys they proved owning, naming this
 * contract's buyer, seller, Buy Offer and amount.
 *
 * Throws INVALID_BUY_OFFER_INSTANT_TRADE_DECLARATION, or
 * INVALID_CONTRACT_TRADE_DETAILS (seller) / INVALID_CONTRACT_TRADE_DETAILS_FOR_BUYER
 * (buyer).
 *
 * @param {object} contract - GET /contract/:id
 * @param {"buyer"|"seller"} role
 * @param {string} privKey - our armored PGP private key
 */
export async function verifyBuyOfferContractTradeDetails(contract, role, privKey) {
  if (contract?.validateEncryptedTradeDetails !== true) return;
  if (!isBuyOfferContract(contract)) return;
  const buyOfferId = String(contract.buyOffer69Id);

  let isInstantTrade;
  try {
    isInstantTrade = await getInstantTradeFromDeclaration({
      offerId: buyOfferId,
      sellerId: contract.buyer.id,
      sellerPgpPublicKeys: getUserProvenPgpPublicKeys(contract.buyer),
      instantTradeSignature: contract.buyOfferInstantTradeSignature,
      getMessage: getBuyOfferInstantTradeDeclarationMessage,
    });
  } catch (e) {
    console.error("[TradeDetails] buy offer instant trade declaration verification failed:", e);
    throw new Error("INVALID_BUY_OFFER_INSTANT_TRADE_DECLARATION");
  }
  // instant trades carry no trade details
  if (isInstantTrade) return;

  try {
    await readBuyOfferTradeDetails({
      encryptedTradeDetails: contract.encryptedTradeDetails,
      signatures: [
        {
          signature: contract.encryptedTradeDetailsSellerSignature,
          keys: getUserProvenPgpPublicKeys(contract.seller),
        },
        {
          signature: contract.encryptedTradeDetailsBuyerSignature,
          keys: getUserProvenPgpPublicKeys(contract.buyer),
        },
      ],
      expected: {
        buyer: contract.buyer.id,
        seller: contract.seller.id,
        offerId: buyOfferId,
        amount: contract.amount,
      },
      privKey,
    });
  } catch (e) {
    console.error("[TradeDetails] buy offer trade details verification failed:", e);
    throw new Error(
      role === "seller" ? "INVALID_CONTRACT_TRADE_DETAILS" : "INVALID_CONTRACT_TRADE_DETAILS_FOR_BUYER",
    );
  }
}
