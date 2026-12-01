import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import * as openpgp from "openpgp";

vi.mock("./sessionGuard.js", () => ({ fetchWithSessionCheck: vi.fn() }));

import { fetchWithSessionCheck } from "./sessionGuard.js";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import {
  declareOldOfferId,
  getOldOfferIdDeclarationMessage,
  getOwnPgpPublicKeys,
  isValidOldOfferIdDeclaration,
  submitOldOfferIdSignature,
} from "./oldOfferIdSignature.js";

const jsonRes = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

// Drives fake setTimeout while letting openpgp's real async work run.
async function settle(promise) {
  let done = false;
  promise.finally(() => { done = true; });
  for (let i = 0; i < 1000 && !done; i++) {
    await new Promise((r) => setImmediate(r));
    await vi.advanceTimersByTimeAsync(100);
  }
  return promise;
}

describe("getOldOfferIdDeclarationMessage", () => {
  it("joins old and new offer ids", () => {
    expect(getOldOfferIdDeclarationMessage("40", "52")).toBe("40-52");
  });
});

describe("submitOldOfferIdSignature", () => {
  let key;
  beforeAll(async () => {
    key = await openpgp.generateKey({ type: "ecc", curve: "ed25519Legacy", userIDs: [{ name: "seller" }] });
  });
  beforeEach(() => {
    vi.stubGlobal("window", {
      __PEACH_AUTH__: { token: "t", pgpPrivKey: key.privateKey, baseUrl: "https://api/v1" },
    });
    fetchWithSessionCheck.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("signs <oldOfferId>-<newOfferId> using the oldOfferId the new offer carries", async () => {
    // offer 40 was revived as 47, which is now revived as 52: the server keeps
    // the original (40) as oldOfferId
    fetchWithSessionCheck
      .mockResolvedValueOnce(jsonRes(200, { id: "52", type: "ask", oldOfferId: "40", oldOfferIdSignature: null }))
      .mockResolvedValueOnce(jsonRes(200, { success: true }));
    expect(await submitOldOfferIdSignature(52, "40")).toBe(true);

    expect(fetchWithSessionCheck.mock.calls[0][0]).toBe("https://api/v1/offer/52/details");
    const [url, init] = fetchWithSessionCheck.mock.calls[1];
    expect(url).toBe("https://api/v069/sellOffer/52/oldOfferIdSignature");
    expect(init.method).toBe("POST");
    const { oldOfferIdSignature } = JSON.parse(init.body);
    const { signatures } = await openpgp.verify({
      message: await openpgp.createMessage({ text: "40-52" }),
      signature: await openpgp.readSignature({ armoredSignature: oldOfferIdSignature }),
      verificationKeys: await openpgp.readKey({ armoredKey: key.publicKey }),
    });
    expect(await signatures[0].verified).toBe(true);
  });

  it("does nothing when the offer is already signed", async () => {
    fetchWithSessionCheck.mockResolvedValueOnce(jsonRes(200, { id: "52", type: "ask", oldOfferId: "40", oldOfferIdSignature: "sig" }));
    expect(await submitOldOfferIdSignature("52", "40")).toBe(true);
    expect(fetchWithSessionCheck).toHaveBeenCalledTimes(1);
  });

  it("gives up without retrying when the offer has no oldOfferId", async () => {
    fetchWithSessionCheck.mockResolvedValueOnce(jsonRes(200, { id: "52", type: "ask" }));
    expect(await submitOldOfferIdSignature("52", "40")).toBe(false);
    expect(fetchWithSessionCheck).toHaveBeenCalledTimes(1);
  });

  it("retries 5 times, 1 s apart, then resolves false without throwing", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    fetchWithSessionCheck.mockImplementation(async (url) =>
      url.endsWith("/oldOfferIdSignature")
        ? jsonRes(401, { error: "Invalid oldOfferIdSignature" })
        : jsonRes(200, { id: "52", type: "ask", oldOfferId: "40", oldOfferIdSignature: null }),
    );
    expect(await settle(submitOldOfferIdSignature("52", "40"))).toBe(false);
    const posts = fetchWithSessionCheck.mock.calls.filter(([url]) => url.endsWith("/oldOfferIdSignature"));
    expect(posts).toHaveLength(6);
    expect(console.error.mock.calls[0].join(" ")).toContain('signed: "40-52"');
  });

  it("never signs an oldOfferId other than the expected one", async () => {
    fetchWithSessionCheck.mockResolvedValueOnce(
      jsonRes(200, { id: "52", type: "ask", oldOfferId: "41", oldOfferIdSignature: null }),
    );
    expect(await submitOldOfferIdSignature("52", "40")).toBe(false);
    expect(fetchWithSessionCheck).toHaveBeenCalledTimes(1);
  });

  it("never signs when the server returns another offer", async () => {
    fetchWithSessionCheck.mockResolvedValueOnce(
      jsonRes(200, { id: "53", type: "ask", oldOfferId: "40", oldOfferIdSignature: null }),
    );
    expect(await submitOldOfferIdSignature("52", "40")).toBe(false);
    fetchWithSessionCheck.mockResolvedValueOnce(
      jsonRes(200, { id: "52", type: "bid", oldOfferId: "40", oldOfferIdSignature: null }),
    );
    expect(await submitOldOfferIdSignature("52", "40")).toBe(false);
    expect(fetchWithSessionCheck).toHaveBeenCalledTimes(2);
  });

  it("retries a failed offer fetch", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    fetchWithSessionCheck
      .mockResolvedValueOnce(jsonRes(500, null))
      .mockResolvedValueOnce(jsonRes(200, { id: "52", type: "ask", oldOfferId: "40", oldOfferIdSignature: null }))
      .mockResolvedValueOnce(jsonRes(200, { success: true }));
    expect(await settle(submitOldOfferIdSignature("52", "40"))).toBe(true);
    expect(fetchWithSessionCheck).toHaveBeenCalledTimes(3);
  });
});

describe("isValidOldOfferIdDeclaration / getOwnPgpPublicKeys / declareOldOfferId", () => {
  const peachSecret = secp256k1.utils.randomSecretKey();
  const peachId = bytesToHex(secp256k1.getPublicKey(peachSecret, true));
  const otherSecret = secp256k1.utils.randomSecretKey();
  const proofBy = (publicKey, secret = peachSecret) =>
    bytesToHex(secp256k1.sign(sha256(utf8ToBytes(publicKey)), secret, { prehash: false }));
  let current, otherDevice, stranger;
  const signWith = async (key, text) =>
    openpgp.sign({
      message: await openpgp.createMessage({ text }),
      signingKeys: await openpgp.readPrivateKey({ armoredKey: key.privateKey }),
      detached: true,
    });

  beforeAll(async () => {
    const gen = (name) => openpgp.generateKey({ type: "ecc", curve: "ed25519Legacy", userIDs: [{ name }] });
    [current, otherDevice, stranger] = await Promise.all([gen("current"), gen("other device"), gen("stranger")]);
  }, 30_000);
  beforeEach(() => {
    vi.stubGlobal("window", {
      __PEACH_AUTH__: { token: "t", pgpPrivKey: current.privateKey, baseUrl: "https://api/v1", peachId },
    });
    fetchWithSessionCheck.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const profile = (keys) => jsonRes(200, { id: peachId, pgpPublicKeys: keys });

  it("treats an offer without oldOfferId as valid and a missing signature as invalid", async () => {
    expect(await isValidOldOfferIdDeclaration({ id: "52", validateOldOfferIdSignature: true, ownPgpPublicKeys: [] })).toBe(true);
    expect(
      await isValidOldOfferIdDeclaration({
        id: "52",
        oldOfferId: "40",
        validateOldOfferIdSignature: true,
        ownPgpPublicKeys: [current.publicKey],
      }),
    ).toBe(false);
  });

  it("accepts a declaration by the held key or by another proven key of ours", async () => {
    fetchWithSessionCheck.mockResolvedValueOnce(
      profile([
        { publicKey: otherDevice.publicKey, proof: proofBy(otherDevice.publicKey) },
        { publicKey: stranger.publicKey, proof: proofBy(stranger.publicKey, otherSecret) },
        { publicKey: stranger.publicKey },
      ]),
    );
    const ownPgpPublicKeys = await getOwnPgpPublicKeys();
    expect(fetchWithSessionCheck.mock.calls[0][0]).toBe(`https://api/v1/user/${peachId}`);
    expect(ownPgpPublicKeys).toHaveLength(2);

    for (const key of [current, otherDevice]) {
      expect(
        await isValidOldOfferIdDeclaration({
          id: "52",
          oldOfferId: 40,
          oldOfferIdSignature: await signWith(key, "40-52"),
          validateOldOfferIdSignature: true,
          ownPgpPublicKeys,
        }),
      ).toBe(true);
    }
    // an unproven key on our profile (e.g. added by the server) does not count
    expect(
      await isValidOldOfferIdDeclaration({
        id: "52",
        oldOfferId: "40",
        oldOfferIdSignature: await signWith(stranger, "40-52"),
        validateOldOfferIdSignature: true,
        ownPgpPublicKeys,
      }),
    ).toBe(false);
    // a valid signature for another offer pair does not count either
    expect(
      await isValidOldOfferIdDeclaration({
        id: "52",
        oldOfferId: "41",
        oldOfferIdSignature: await signWith(current, "40-52"),
        validateOldOfferIdSignature: true,
        ownPgpPublicKeys,
      }),
    ).toBe(false);
  });

  it("only enforces the declaration when validateOldOfferIdSignature is true", async () => {
    for (const validateOldOfferIdSignature of [undefined, false, "true", 1, null]) {
      expect(
        await isValidOldOfferIdDeclaration({
          id: "52",
          oldOfferId: "40",
          oldOfferIdSignature: null,
          validateOldOfferIdSignature,
          ownPgpPublicKeys: [],
        }),
      ).toBe(true);
    }
  });

  it("carries the original over unchecked when validation is off, still only signing the expected id", async () => {
    route([
      ["/offer/47/details", jsonRes(200, { id: 47, type: "ask", oldOfferId: 40, oldOfferIdSignature: null, validateOldOfferIdSignature: false })],
      ["/offer/52/details", jsonRes(200, { id: 52, type: "ask", oldOfferId: 40, oldOfferIdSignature: null })],
      ["/sellOffer/52/oldOfferIdSignature", jsonRes(200, { success: true })],
    ]);
    expect(await declareOldOfferId("47", "52")).toBe(true);
    // the own-keys lookup is skipped
    expect(fetchWithSessionCheck.mock.calls.some(([url]) => url.includes("/user/"))).toBe(false);
  });

  it("still has the held key when the profile can't be loaded", async () => {
    fetchWithSessionCheck.mockResolvedValueOnce(jsonRes(500, null));
    expect(await getOwnPgpPublicKeys()).toHaveLength(1);
  });

  const route = (routes) =>
    fetchWithSessionCheck.mockImplementation(async (url) => {
      for (const [suffix, res] of routes) if (url.endsWith(suffix)) return typeof res === "function" ? res() : res;
      return jsonRes(404, null);
    });

  it("declares the republished offer itself when it was never republished", async () => {
    route([
      ["/offer/47/details", jsonRes(200, { id: 47, type: "ask" })],
      [`/user/${peachId}`, profile([])],
      ["/offer/52/details", jsonRes(200, { id: 52, type: "ask", oldOfferId: 47, oldOfferIdSignature: null })],
      ["/sellOffer/52/oldOfferIdSignature", jsonRes(200, { success: true })],
    ]);
    expect(await declareOldOfferId("47", 52)).toBe(true);
  });

  it("carries a validly declared original over", async () => {
    const sig4047 = await signWith(current, "40-47");
    route([
      ["/offer/47/details", jsonRes(200, { id: 47, type: "ask", oldOfferId: 40, oldOfferIdSignature: sig4047, validateOldOfferIdSignature: true })],
      [`/user/${peachId}`, profile([])],
      ["/offer/52/details", jsonRes(200, { id: 52, type: "ask", oldOfferId: 40, oldOfferIdSignature: null })],
      ["/sellOffer/52/oldOfferIdSignature", jsonRes(200, { success: true })],
    ]);
    expect(await declareOldOfferId("47", "52")).toBe(true);
  });

  it("signs nothing when the republished offer's own declaration is invalid", async () => {
    route([
      ["/offer/47/details", jsonRes(200, { id: 47, type: "ask", oldOfferId: 40, oldOfferIdSignature: await signWith(stranger, "40-47"), validateOldOfferIdSignature: true })],
      [`/user/${peachId}`, profile([])],
    ]);
    expect(await declareOldOfferId("47", "52")).toBe(false);
    expect(fetchWithSessionCheck.mock.calls.some(([url]) => url.endsWith("/oldOfferIdSignature"))).toBe(false);
  });

  it("signs nothing when the new offer points elsewhere", async () => {
    route([
      ["/offer/47/details", jsonRes(200, { id: 47, type: "ask" })],
      [`/user/${peachId}`, profile([])],
      ["/offer/52/details", jsonRes(200, { id: 52, type: "ask", oldOfferId: 33, oldOfferIdSignature: null })],
    ]);
    expect(await declareOldOfferId("47", "52")).toBe(false);
    expect(fetchWithSessionCheck.mock.calls.some(([url]) => url.endsWith("/oldOfferIdSignature"))).toBe(false);
  });
});
