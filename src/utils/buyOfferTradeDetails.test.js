import { describe, it, expect, beforeAll } from "vitest";
import * as openpgp from "openpgp";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import {
  buildBuyOfferTradeDetailsPlaintext,
  countersignBuyOfferTradeDetails,
  createBuyOfferTradeDetails,
  verifyBuyOfferContractTradeDetails,
} from "./buyOfferTradeDetails.js";
import {
  getBuyOfferInstantTradeDeclarationMessage,
  getInstantTradeDeclarationMessage,
} from "./instantTradeSignature.js";
import { InvalidTradeDetailsError } from "./tradeDetails.js";

const genKey = (name) =>
  openpgp.generateKey({ type: "ecc", curve: "ed25519Legacy", userIDs: [{ name }] });
const peachIdOf = (secret) => bytesToHex(secp256k1.getPublicKey(secret, true));
const peachSign = (message, secret) =>
  bytesToHex(secp256k1.sign(sha256(utf8ToBytes(message)), secret, { prehash: false }));
const proven = (publicKey, secret) => ({ publicKey, proof: peachSign(publicKey, secret) });

const buyerSecret = secp256k1.utils.randomSecretKey();
const buyerId = peachIdOf(buyerSecret);
const sellerSecret = secp256k1.utils.randomSecretKey();
const sellerId = peachIdOf(sellerSecret);
const buyOfferId = "12";

const details = {
  buyer: buyerId,
  seller: sellerId,
  offerId: buyOfferId,
  paymentMethod: "sepa",
  amount: 50000,
  price: 30.1,
  premium: 2,
  currency: "EUR",
};
const expected = {
  buyer: buyerId,
  seller: sellerId,
  offerId: buyOfferId,
  amount: 50000,
  paymentMethod: "sepa",
  currency: "EUR",
};

let buyerKey, sellerKey, buyerUser, sellerUser;
beforeAll(async () => {
  [buyerKey, sellerKey] = await Promise.all([genKey("buyer"), genKey("seller")]);
  buyerUser = { id: buyerId, pgpPublicKeys: [proven(buyerKey.publicKey, buyerSecret)] };
  sellerUser = { id: sellerId, pgpPublicKeys: [proven(sellerKey.publicKey, sellerSecret)] };
});

describe("Buy Offer instant trade declaration", () => {
  it("matches the server sentence", () => {
    expect(getBuyOfferInstantTradeDeclarationMessage("02abcdef0123", "12", true)).toBe(
      "I, user peach02abcdef, declare that the buy offer with id 12 is instant trade",
    );
    expect(getBuyOfferInstantTradeDeclarationMessage("02abcdef0123", "12", false)).toBe(
      "I, user peach02abcdef, declare that the buy offer with id 12 is NOT instant trade",
    );
  });
  it("is not the Sell Offer sentence of the same id", () => {
    expect(getBuyOfferInstantTradeDeclarationMessage(buyerId, "12", false)).not.toBe(
      getInstantTradeDeclarationMessage(buyerId, "12", false),
    );
  });
});

describe("Buy Offer trade details", () => {
  it("serializes in the app's field order, with offerType first", () => {
    expect(buildBuyOfferTradeDetailsPlaintext(details)).toBe(
      `{"offerType":"buyOffer","buyer":"${buyerId}","seller":"${sellerId}","offerId":12,"paymentMethod":"sepa","amount":"50000","price":30.1,"premium":2,"currency":"EUR"}`,
    );
  });

  it("goes seller → buyer → contract check", async () => {
    const written = await createBuyOfferTradeDetails(
      details,
      [buyerKey.publicKey],
      sellerKey.privateKey,
    );
    const encryptedTradeDetailsBuyerSignature = await countersignBuyOfferTradeDetails({
      ...written,
      sellerPgpPublicKeys: [sellerKey.publicKey],
      expected,
      buyerPrivKey: buyerKey.privateKey,
    });
    const contract = {
      validateEncryptedTradeDetails: true,
      buyOffer69Id: 12,
      amount: 50000,
      buyer: buyerUser,
      seller: sellerUser,
      buyOfferInstantTradeSignature: peachSign(
        getBuyOfferInstantTradeDeclarationMessage(buyerId, buyOfferId, false),
        buyerSecret,
      ),
      ...written,
      encryptedTradeDetailsBuyerSignature,
    };
    // both traders can read and check it
    await expect(
      verifyBuyOfferContractTradeDetails(contract, "seller", sellerKey.privateKey),
    ).resolves.toBeUndefined();
    await expect(
      verifyBuyOfferContractTradeDetails(contract, "buyer", buyerKey.privateKey),
    ).resolves.toBeUndefined();

    await expect(
      verifyBuyOfferContractTradeDetails({ ...contract, amount: 1 }, "buyer", buyerKey.privateKey),
    ).rejects.toThrow("INVALID_CONTRACT_TRADE_DETAILS_FOR_BUYER");
    await expect(
      verifyBuyOfferContractTradeDetails(
        { ...contract, encryptedTradeDetailsBuyerSignature: written.encryptedTradeDetailsSellerSignature },
        "seller",
        sellerKey.privateKey,
      ),
    ).rejects.toThrow("INVALID_CONTRACT_TRADE_DETAILS");
    await expect(
      verifyBuyOfferContractTradeDetails(
        { ...contract, buyOfferInstantTradeSignature: null },
        "seller",
        sellerKey.privateKey,
      ),
    ).rejects.toThrow("INVALID_BUY_OFFER_INSTANT_TRADE_DECLARATION");
  });

  it("never countersigns details of another trade", async () => {
    const written = await createBuyOfferTradeDetails(
      { ...details, amount: 49999 },
      [buyerKey.publicKey],
      sellerKey.privateKey,
    );
    await expect(
      countersignBuyOfferTradeDetails({
        ...written,
        sellerPgpPublicKeys: [sellerKey.publicKey],
        expected,
        buyerPrivKey: buyerKey.privateKey,
      }),
    ).rejects.toBeInstanceOf(InvalidTradeDetailsError);
  });

  it("skips the details of an instant trade", async () => {
    await expect(
      verifyBuyOfferContractTradeDetails(
        {
          validateEncryptedTradeDetails: true,
          buyOffer69Id: 12,
          buyer: buyerUser,
          seller: sellerUser,
          buyOfferInstantTradeSignature: peachSign(
            getBuyOfferInstantTradeDeclarationMessage(buyerId, buyOfferId, true),
            buyerSecret,
          ),
        },
        "seller",
        sellerKey.privateKey,
      ),
    ).resolves.toBeUndefined();
  });
});
