import { describe, it, expect } from "vitest";
import { HDKey } from "@scure/bip32";
import * as bip39 from "@scure/bip39";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { generateEphemeralKeyPair, decryptPGPMessage } from "./pgp.js";
import {
  deriveBuyOfferPubKey,
  deriveEscrowV4SellerPubKey,
  deriveOwnEscrowV4PubKey,
} from "./escrow.js";
import { createSellerNonce, getEscrowV4Address, verifyEscrowV4 } from "./escrowV4.js";

const TESTNET_VERSIONS = { private: 0x04358394, public: 0x043587cf };
const MNEMONIC =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
const toHex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const fromHex = (h) => Uint8Array.from(h.match(/../g), (b) => parseInt(b, 16));

/** computed with the server's PeachBitcoinDisputeEscrow on regtest (same vector as the app) */
const SERVER_VECTOR = {
  buyerPublicKey: "031b84c5567b126440995d3ed5aaba0565d71e1834604819ff9c17f5e9d5dd078f",
  sellerPublicKey: "024d4b6cd1361032ca9bd2aeb9d900aa4d45d9ead80ac9423374c451a7254d0766",
  buyerSecretHash: "a9592ad6e8b4b5042937a3ee0d425d17c40d04b3",
  sellerSecretHash: "eb7d1249ee380c3bcbe709c1554d7fbb30057576",
  address: "bcrt1p0t92lka0ahdw8zy0ajyp3fqhgwcjkzkh2dwgp7vmzgrp8l4nw0qs67p2le",
};

const root = HDKey.fromMasterSeed(bip39.mnemonicToSeedSync(MNEMONIC), TESTNET_VERSIONS);
const multisigXpub = root.derive("m/84'/1'/0'/55'").publicExtendedKey;

describe("escrow v4 keys", () => {
  it("derives the Buy Offer key at 55'/4/<id>, as the app does with the private key", () => {
    expect(deriveBuyOfferPubKey(multisigXpub, 12)).toBe(
      toHex(root.derive("m/84'/1'/0'/55'/4/12").publicKey),
    );
  });
  it("derives the seller escrow key at 55'/5/<id>", () => {
    expect(deriveEscrowV4SellerPubKey(multisigXpub, "12")).toBe(
      toHex(root.derive("m/84'/1'/0'/55'/5/12").publicKey),
    );
  });
  it("picks our own key by role", () => {
    const contract = { buyOffer69Id: 7 };
    expect(deriveOwnEscrowV4PubKey(multisigXpub, contract, "buyer")).toBe(
      deriveBuyOfferPubKey(multisigXpub, 7),
    );
    expect(deriveOwnEscrowV4PubKey(multisigXpub, contract, "seller")).toBe(
      deriveEscrowV4SellerPubKey(multisigXpub, 7),
    );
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

describe("verifyEscrowV4", () => {
  const { address, ...keys } = SERVER_VECTOR;
  const contract = { escrow: address, escrowV4: keys };

  it("passes for our own key in our own place", () => {
    expect(() => verifyEscrowV4(contract, "buyer", keys.buyerPublicKey)).not.toThrow();
    expect(() => verifyEscrowV4(contract, "seller", keys.sellerPublicKey)).not.toThrow();
  });
  it("refuses an escrow without our key", () => {
    expect(() => verifyEscrowV4(contract, "seller", keys.buyerPublicKey)).toThrow(
      "ESCROW_KEY_MISMATCH",
    );
  });
  it("refuses an address that isn't the escrow of these keys", () => {
    expect(() =>
      verifyEscrowV4(
        { ...contract, escrowV4: { ...keys, buyerSecretHash: "00".repeat(20) } },
        "seller",
        keys.sellerPublicKey,
      ),
    ).toThrow("ESCROW_ADDRESS_MISMATCH");
  });
  it("refuses a contract without escrow v4 data", () => {
    expect(() => verifyEscrowV4({ escrow: address }, "buyer", keys.buyerPublicKey)).toThrow(
      "MISSING_DATA",
    );
  });
});

describe("createSellerNonce", () => {
  it("makes a BIP-327 nonce whose secret only we can read", async () => {
    const { privateKeyArmored } = await generateEphemeralKeyPair();
    const escrowPublicKey = deriveEscrowV4SellerPubKey(multisigXpub, 3);

    const { musigPublicNonce, musigSecretNonceEncrypted } = await createSellerNonce(
      escrowPublicKey,
      privateKeyArmored,
    );

    expect(musigPublicNonce).toHaveLength(132);
    const secretHex = await decryptPGPMessage(musigSecretNonceEncrypted, privateKeyArmored);
    const secret = fromHex(secretHex);
    // k1 || k2 || publicKey, the layout the app's musig addExternalNonce reads
    expect(secret).toHaveLength(97);
    expect(toHex(secret.subarray(64))).toBe(escrowPublicKey);
    const point = (k) => toHex(secp256k1.getPublicKey(k, true));
    expect(musigPublicNonce).toBe(point(secret.subarray(0, 32)) + point(secret.subarray(32, 64)));
  });
});
