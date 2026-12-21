import { describe, it, expect } from "vitest";
import { HDKey } from "@scure/bip32";
import * as bip39 from "@scure/bip39";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import {
  deriveBuyOfferPubKey,
  deriveBuyerEscrowV4PubKey,
  deriveSellOfferTradeBuyerPubKey,
} from "./escrow.js";
import {
  getEscrowV4Address,
  getEscrowV4SellerDataFromSellOfferMessage,
  getEscrowV4SellerDataMessage,
  getOriginSellOfferId,
  getUnmovedOriginSellOfferId,
  isEscrowV4SellOfferContract,
  isPreTradeEscrowOffer,
  isVipSellOffer,
  isWaitingForEscrowV4SellerData,
  verifyEscrowV4,
} from "./escrowV4.js";

const TESTNET_VERSIONS = { private: 0x04358394, public: 0x043587cf };
const MNEMONIC =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
const toHex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");

/** computed with the server's PeachBitcoinDisputeEscrow on regtest (same vector as the app) */
const SERVER_VECTOR = {
  buyerPublicKey: "031b84c5567b126440995d3ed5aaba0565d71e1834604819ff9c17f5e9d5dd078f",
  sellerPublicKey: "024d4b6cd1361032ca9bd2aeb9d900aa4d45d9ead80ac9423374c451a7254d0766",
  sellerLeafPublicKey: "023c72addb4fdf09af94f0c94d7fe92a386a7e70cf8a1d85916386bb2535c7b1b1",
  buyerSecretHash: "a9592ad6e8b4b5042937a3ee0d425d17c40d04b3",
  sellerSecretHash: "eb7d1249ee380c3bcbe709c1554d7fbb30057576",
  address: "bcrt1p20fd9rhu6dsx6n25sf5d8vg5p27l4umr79xxmq3j3mcld63lpvvs7zn6r8",
};

const root = HDKey.fromMasterSeed(bip39.mnemonicToSeedSync(MNEMONIC), TESTNET_VERSIONS);
const multisigXpub = root.derive("m/84'/1'/0'/55'").publicExtendedKey;

describe("escrow v4 keys", () => {
  it("derives the Buy Offer key at 55'/4/<id>, as the app does with the private key", () => {
    expect(deriveBuyOfferPubKey(multisigXpub, 12)).toBe(
      toHex(root.derive("m/84'/1'/0'/55'/4/12").publicKey),
    );
  });
  it("derives our own key as buyer from the contract's Buy Offer id", () => {
    expect(deriveBuyerEscrowV4PubKey(multisigXpub, { buyOffer69Id: 7 })).toBe(
      deriveBuyOfferPubKey(multisigXpub, 7),
    );
    expect(() => deriveBuyerEscrowV4PubKey(multisigXpub, {})).toThrow("MISSING_DATA");
  });
  it("derives the buyer key of a trade on a non-VIP Sell Offer at 55'/11/<id>", () => {
    expect(deriveSellOfferTradeBuyerPubKey(multisigXpub, 42)).toBe(
      toHex(root.derive("m/84'/1'/0'/55'/11/42").publicKey),
    );
    expect(() => deriveSellOfferTradeBuyerPubKey(multisigXpub, 0)).toThrow("MISSING_DATA");
  });
  it("derives our own key as buyer from the origin Sell Offer when there is one", () => {
    expect(
      deriveBuyerEscrowV4PubKey(multisigXpub, { buyOffer69Id: 7, escrowV4: { originSellOfferId: 42 } }),
    ).toBe(deriveSellOfferTradeBuyerPubKey(multisigXpub, 42));
  });
});

describe("non-VIP Sell Offers", () => {
  it("tells non-VIP Sell Offers and the contracts that come from them", () => {
    expect(isPreTradeEscrowOffer({ escrowVersion: 5 })).toBe(true);
    expect(isPreTradeEscrowOffer({ escrowVersion: 2 })).toBe(false);
    const contract = { escrowVersion: 4, escrowV4: { originSellOfferId: 42 } };
    expect(getOriginSellOfferId(contract)).toBe(42);
    expect(isEscrowV4SellOfferContract(contract)).toBe(true);
    expect(isEscrowV4SellOfferContract({ escrowVersion: 4, escrowV4: {} })).toBe(false);
    expect(getOriginSellOfferId({ escrowV4: { originSellOfferId: "42" } })).toBe(undefined);
  });
  it("tells VIP Sell Offers", () => {
    expect(isVipSellOffer({ escrowVersion: 2 })).toBe(true);
    expect(isVipSellOffer({ escrowVersion: 5 })).toBe(false);
    expect(isVipSellOffer({ escrowVersion: 4 })).toBe(false);
    expect(isVipSellOffer({})).toBe(false);
    expect(isVipSellOffer(null)).toBe(false);
  });
  it("knows whether the origin's coins were moved", () => {
    const contract = { escrowVersion: 4, escrowV4: { originSellOfferId: 42 } };
    expect(getUnmovedOriginSellOfferId(contract)).toBe(42);
    expect(
      getUnmovedOriginSellOfferId({ ...contract, escrowV4: { originSellOfferId: 42, moveTxId: "ee" } }),
    ).toBe(undefined);
    expect(getUnmovedOriginSellOfferId({ escrowVersion: 4, escrowV4: {} })).toBe(undefined);
  });
});

describe("getEscrowV4Address", () => {
  it("builds the same address as the server", () => {
    expect(getEscrowV4Address(SERVER_VECTOR, { bech32: "bcrt", pubKeyHash: 0x6f, scriptHash: 0xc4, wif: 0xef })).toBe(
      SERVER_VECTOR.address,
    );
  });
  it("refuses secret hashes that are not 20 bytes", () => {
    expect(() => getEscrowV4Address({ ...SERVER_VECTOR, buyerSecretHash: "00" })).toThrow(
      "INVALID_ESCROW_V4",
    );
  });
});

// the same vectors as the server's escrowV4SellerData.spec.ts and the app
describe("escrow v4 signed messages", () => {
  it("builds the seller data message with a fixed key order", () => {
    expect(
      getEscrowV4SellerDataMessage({
        peachFeeAddress: "bcrt1qfee",
        returnAddress: "bcrt1qreturn",
        releaseFeeRate: 3,
        sellerPublicNonce: "aa",
        sellerPublicKey: "02bb",
        sellerLeafPublicKey: "02cc",
        buyerId: "03buyer",
        contractId: "1-2",
      }),
    ).toBe(
      '{"type":"peachEscrowV4SellerData","contractId":"1-2","buyerId":"03buyer",' +
        '"sellerPublicKey":"02bb","sellerLeafPublicKey":"02cc",' +
        '"sellerPublicNonce":"aa","releaseFeeRate":3,' +
        '"returnAddress":"bcrt1qreturn","peachFeeAddress":"bcrt1qfee"}',
    );
  });
});

describe("escrow v4 signed messages of a non-VIP Sell Offer trade", () => {
  it("builds the seller data message with a fixed key order (server vector)", () => {
    expect(
      getEscrowV4SellerDataFromSellOfferMessage({
        moveTxId: "ee",
        originSellOfferId: 42,
        peachFeeAddress: "bcrt1qfee",
        returnAddress: "bcrt1qreturn",
        releaseFeeRate: 3,
        sellerPublicNonce: "aa",
        sellerLeafPublicKey: "02cc",
        sellerPublicKey: "02bb",
        buyerId: "03buyer",
        contractId: "1-2",
      }),
    ).toBe(
      '{"type":"peachEscrowV4SellerDataFromSellOffer","contractId":"1-2",' +
        '"buyerId":"03buyer","sellerPublicKey":"02bb","sellerLeafPublicKey":"02cc",' +
        '"sellerPublicNonce":"aa","releaseFeeRate":3,' +
        '"returnAddress":"bcrt1qreturn","peachFeeAddress":"bcrt1qfee",' +
        '"originSellOfferId":42,"moveTxId":"ee"}',
    );
  });
});

describe("verifyEscrowV4", () => {
  const { address, ...keys } = SERVER_VECTOR;
  const sellerSecret = secp256k1.utils.randomSecretKey();
  const sellerId = bytesToHex(secp256k1.getPublicKey(sellerSecret, true));
  const otherSecret = secp256k1.utils.randomSecretKey();
  const buyerId = bytesToHex(secp256k1.getPublicKey(otherSecret, true));
  const signed = {
    sellerPublicNonce: "02".repeat(66),
    returnAddress: "bcrt1qreturn",
    releaseFeeRate: 3,
    peachFeeAddress: "bcrt1qfee",
  };
  const signAs = (secret, message) =>
    bytesToHex(secp256k1.sign(sha256(utf8ToBytes(message)), secret, { prehash: false }));
  const messageOf = (contractId, escrowV4) =>
    getEscrowV4SellerDataMessage({ contractId, buyerId, ...escrowV4 });
  const escrowV4 = {
    ...keys,
    ...signed,
    sellerDataSubmitted: true,
    sellerDataSignature: signAs(sellerSecret, messageOf("1-2", { ...keys, ...signed })),
  };
  const contract = {
    id: "1-2",
    escrow: address,
    buyer: { id: buyerId },
    seller: { id: sellerId },
    escrowV4,
  };
  const asBuyer = { ownPublicKey: keys.buyerPublicKey };
  const asSeller = { ownPeachId: sellerId };

  it("passes for the buyer's own key, and for the seller's own signed data", () => {
    expect(() => verifyEscrowV4(contract, "buyer", asBuyer)).not.toThrow();
    expect(() => verifyEscrowV4(contract, "seller", asSeller)).not.toThrow();
  });
  it("refuses an escrow without our key, or a contract that isn't ours", () => {
    expect(() =>
      verifyEscrowV4(contract, "buyer", { ownPublicKey: keys.sellerPublicKey }),
    ).toThrow("ESCROW_KEY_MISMATCH");
    expect(() => verifyEscrowV4(contract, "seller", { ownPeachId: buyerId })).toThrow(
      "ESCROW_KEY_MISMATCH",
    );
  });
  it("refuses seller data that is not what the seller signed", () => {
    for (const changed of [
      { releaseFeeRate: 4 },
      { peachFeeAddress: "bcrt1qother" },
      { returnAddress: "bcrt1qother" },
      { sellerPublicNonce: "03".repeat(66) },
      { sellerLeafPublicKey: keys.buyerPublicKey },
    ]) {
      expect(() =>
        verifyEscrowV4({ ...contract, escrowV4: { ...escrowV4, ...changed } }, "buyer", asBuyer),
      ).toThrow("INVALID_SELLER_DATA_SIGNATURE");
    }
    // signed by someone else than the seller
    expect(() =>
      verifyEscrowV4(
        {
          ...contract,
          escrowV4: {
            ...escrowV4,
            sellerDataSignature: signAs(otherSecret, messageOf("1-2", escrowV4)),
          },
        },
        "seller",
        asSeller,
      ),
    ).toThrow("INVALID_SELLER_DATA_SIGNATURE");
    // signed for another contract
    expect(() => verifyEscrowV4({ ...contract, id: "1-3" }, "seller", asSeller)).toThrow(
      "INVALID_SELLER_DATA_SIGNATURE",
    );
  });
  it("refuses a leaf key that is also a MuSig2 key, in either parity", () => {
    const flipParity = (key) => (key.startsWith("02") ? "03" : "02") + key.slice(2);
    for (const key of [keys.sellerPublicKey, keys.buyerPublicKey].flatMap((k) => [k, flipParity(k)])) {
      const changed = { ...escrowV4, sellerLeafPublicKey: key };
      const resigned = {
        ...changed,
        sellerDataSignature: signAs(sellerSecret, messageOf("1-2", changed)),
      };
      expect(() => verifyEscrowV4({ ...contract, escrowV4: resigned }, "buyer", asBuyer)).toThrow(
        "INVALID_ESCROW_V4",
      );
    }
  });
  it("refuses an address that isn't the escrow of these keys", () => {
    expect(() =>
      verifyEscrowV4({ ...contract, escrow: "bcrt1qnottheescrow" }, "seller", asSeller),
    ).toThrow("ESCROW_ADDRESS_MISMATCH");
  });
  it("refuses a contract before the seller's phone sent the escrow data", () => {
    expect(() =>
      verifyEscrowV4(
        { ...contract, escrowV4: { ...keys, sellerDataSubmitted: false } },
        "buyer",
        asBuyer,
      ),
    ).toThrow("ESCROW_NOT_CREATED");
    expect(() => verifyEscrowV4({ escrow: address }, "buyer", asBuyer)).toThrow("MISSING_DATA");
  });
  describe("on a trade on a non-VIP Sell Offer", () => {
    const fromSellOffer = { originSellOfferId: 42, moveTxId: "ee".repeat(32) };
    const messageFromSellOffer = (contractId, data) =>
      getEscrowV4SellerDataFromSellOfferMessage({ contractId, buyerId, ...data });
    const originEscrowV4 = {
      ...keys,
      ...signed,
      ...fromSellOffer,
      sellerDataSubmitted: true,
      sellerDataSignature: signAs(
        sellerSecret,
        messageFromSellOffer("1-2", { ...keys, ...signed, ...fromSellOffer }),
      ),
    };
    const originContract = { ...contract, escrowV4: originEscrowV4 };

    it("passes when the seller signed the origin and the move", () => {
      expect(() => verifyEscrowV4(originContract, "buyer", asBuyer)).not.toThrow();
      expect(() => verifyEscrowV4(originContract, "seller", asSeller)).not.toThrow();
    });
    it("refuses another origin, another move, or the Buy Offer message", () => {
      for (const changed of [{ originSellOfferId: 43 }, { moveTxId: "ff".repeat(32) }]) {
        expect(() =>
          verifyEscrowV4(
            { ...contract, escrowV4: { ...originEscrowV4, ...changed } },
            "buyer",
            asBuyer,
          ),
        ).toThrow("INVALID_SELLER_DATA_SIGNATURE");
      }
      // signed as a Buy Offer trade: the origin and the move aren't covered
      expect(() =>
        verifyEscrowV4(
          { ...contract, escrowV4: { ...escrowV4, ...fromSellOffer } },
          "buyer",
          asBuyer,
        ),
      ).toThrow("INVALID_SELLER_DATA_SIGNATURE");
    });
    it("refuses seller data without the move, or a malformed origin", () => {
      const { moveTxId: _moveTxId, ...withoutMove } = originEscrowV4;
      expect(() => verifyEscrowV4({ ...contract, escrowV4: withoutMove }, "buyer", asBuyer)).toThrow(
        "ESCROW_NOT_CREATED",
      );
      expect(() =>
        verifyEscrowV4(
          { ...contract, escrowV4: { ...originEscrowV4, originSellOfferId: "42" } },
          "buyer",
          asBuyer,
        ),
      ).toThrow("INVALID_ESCROW_V4");
    });
  });
  it("knows when the contract waits for the seller's phone", () => {
    const waiting = {
      escrowVersion: 4,
      escrow: null,
      escrowV4: { sellerDataSubmitted: false },
    };
    expect(isWaitingForEscrowV4SellerData(waiting)).toBe(true);
    expect(isWaitingForEscrowV4SellerData({ ...waiting, canceled: true })).toBe(false);
    expect(isWaitingForEscrowV4SellerData(contract)).toBe(false);
  });
});
