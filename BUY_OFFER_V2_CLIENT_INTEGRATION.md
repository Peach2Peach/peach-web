# Buy Offer v2 (public key + ownership proof) — Client Integration

Server-side spec for the new Buy Offer flow. Everything described here is
implemented in `peach-server`. It applies to any client (mobile app, web app).

**Your task:** update this client so it follows the spec. Read this repo's
existing Buy Offer, signing and key-derivation code first, and reuse its API
client, error handling and UI patterns. The names used here are API names; they
are not requirements for names inside this client.

"Buy Offer" here always means the SQL-backed offer under `/v069/buyOffer`,
shown as `BuyOffer69` in some places. The legacy `/v1` Redis buy offers are out
of scope.

---

## 0. Summary

Publishing a Buy Offer is now **two requests**:

1. `POST /v069/buyOffer` with `version: 2`. The offer exists but is **not
   public yet**.
2. `POST /v069/buyOffer/:buyOfferId/publicKey` with a bitcoin public key and two
   signatures. The offer becomes visible and tradable.

Other changes:

- Creating a Buy Offer is restricted to eligible users (§2).
- Offers without a public key are hidden from everyone but their owner (§4, §5).
- `publicKey` and `publicKeyOwnershipProof` are returned **only to the offer's
  owner** (§4).
- `GET /v1/user/me` tells the user whether they are whitelisted (§7).

Existing offers will be removed manually on the server, so the client needs no
migration path for old Buy Offers. Old app builds are rejected on creation.

---

## 1. Conventions

- **Authentication:** unchanged, every `/v069` request is authenticated as today.
- **Error body:** `{ "error": <value>, ...extra }`.
- **Error messages replace the error code in the body.** When the server sends a
  human-readable message, `error` contains **that message**, not the code. For
  example, "app needs update" is HTTP 401 with
  `{ "error": "Please update the App to the latest version" }`, and the string
  `APP_NEEDS_UPDATE` does not appear. To tell errors apart, match on the HTTP
  status plus the exact `error` strings listed below.

---

## 2. Create a Buy Offer — `POST /v069/buyOffer`

The request body is the same as today, plus one required field:

```json
{ "version": 2 }
```

`version` must be the **number** `2`. A missing value or the string `"2"` is
rejected.

**Success:** HTTP 200 with the ids of the created offers. **The response no
longer contains the offer itself**, and this is the shape even when only one
offer is created:

```json
{ "ids": [123] }
```

If the client needs the offer's data, fetch it with
`GET /v069/buyOffer/:buyOfferId`. Until §3 is done, its `publicKey` is `null`.

**New errors**

| HTTP | `error` | Meaning |
| --- | --- | --- |
| 401 | `Please update the App to the latest version` | `version` is not `2` |
| 401 | `You dont have enough Reputation to create a Buy Offer. Please interact with Sell Offers instead.` | User is not eligible |

**Eligibility** is decided by the server. A user may create a Buy Offer if any of
these is true:

- they are KYC'd;
- they are whitelisted;
- they have no lost disputes **and** either more than 60 completed buys, or at
  least 30 completed buys and at least 80 completed trades overall.

Counts include linked accounts and only trades settled before 2026-08-31. The
client cannot compute these counts, and there is no endpoint that returns the
decision. Attempt the creation and show the error above when it is refused.
`kyc` and `whitelisted` from `/v1/user/me` are enough to know a user *is*
eligible, but not that they are not.

### `multi`

When `multi` is sent, the server creates `multi` offers and `ids` contains one id
per offer, in creation order. **Each id needs its own §3 request, with its own
key.**

---

## 3. Submit the public key — `POST /v069/buyOffer/:buyOfferId/publicKey`

Owner only. Only for an active offer. The key can be set **once** and cannot be
changed.

```json
{
  "publicKey": "02…66 lowercase hex chars",
  "userSignature": "…",
  "publicKeySignature": "…"
}
```

| Field | Rule |
| --- | --- |
| `publicKey` | Compressed secp256k1 key: **lowercase** hex, 66 chars, starting `02` or `03` |
| `userSignature` | Made with the **user's** private key (the key they authenticate with) |
| `publicKeySignature` | Made with the private key **of `publicKey`** |

### Messages to sign

Exact strings, with no trailing newline. `<userId>` is the **full** user id (the
user's public key in hex), **not** the shortened `peach…` id.

Signed by the user key:

```text
I confirm that I, <userId>, own the public key <publicKey>
```

Signed by the Buy Offer key:

```text
I confirm that the public key <publicKey> belongs to the user <userId>
```

### Signature format

This is the **same scheme as the authentication signature**, so reuse that code
if the client has it:

- ECDSA over secp256k1;
- the digest is a **single SHA-256 of the UTF-8 message**, with no Bitcoin Signed
  Message prefix;
- the signature is **64-byte compact `r || s`** (not DER), encoded as hex or
  base64.

```text
userSignature      = compactHex(ecdsaSign(sha256(userMessage),  userPrivateKey))
publicKeySignature = compactHex(ecdsaSign(sha256(offerMessage), buyOfferPrivateKey))
```

### The Buy Offer key

The server does not define how this key is derived. Generate a **dedicated** key
for each offer using this client's existing key-derivation approach, and make
sure it can be recovered from the user's wallet or backup, since the user must
still control it later. Never send the private key. If this client has no clear
place to derive it from, stop and ask rather than inventing a scheme.

### Responses

| HTTP | Body | Meaning |
| --- | --- | --- |
| 200 | empty | Key stored; the offer is now public |
| 400 | `{ "error": "FORM_INVALID", "details": [...] }` | Malformed key or signature |
| 401 | `{ "error": "Invalid public key ownership proof" }` | A signature does not verify |
| 401 | `{ "error": "Public key already submitted" }` | Key already set |
| 401 | `{ "error": "UNAUTHORIZED" }` | Offer inactive, or user banned/disabled |
| 404 | `{ "error": "NOT_FOUND" }` | Offer missing, or caller is not the owner |

The 200 body is empty; do not parse it as an offer.

### Failure handling

The two requests are not atomic, so handle an offer that exists without a key:

- Run the key step immediately after creation, as one user action.
- If the client loses the `ids` (for example, the app crashes), recover them with
  `GET /v069/buyOffer?ownOffers=true`: every active offer with `publicKey: null`
  still needs a key.
- On a network failure or a crash between the steps, retry. Reuse the **same key**
  for that offer.
- If a retry returns `Public key already submitted`, the earlier attempt
  succeeded. Confirm with `GET /v069/buyOffer/:id` and treat it as success.
- In the user's own offer list, an offer with `publicKey: null` is **not visible
  to anyone else**. Show that state and offer to finish publishing or to delete
  it. Deleting works without a key.

---

## 4. Reading offers

### `GET /v069/buyOffer/:buyOfferId`

| Caller | Offer has key | Offer has no key |
| --- | --- | --- |
| Owner | Full offer, including key and proof | Full offer, `publicKey: null` |
| Anyone else | Offer **without** `publicKey` / `publicKeyOwnershipProof` | **404** `{ "error": "NOT_FOUND" }` |

For non-owners the two fields are **absent**, not `null`. A client must not use
their presence to decide whether another user's offer is tradable: if an offer
reaches a non-owner, it has a key.

`DELETE /v069/buyOffer/:buyOfferId` is unchanged and works without a key.

### Lists

| Endpoint | Offers without a key |
| --- | --- |
| `GET /v069/buyOffer` | Excluded |
| `GET /v069/buyOffer?ownOffers=true` | **Included** (the owner's own offers) |
| `GET /v069/user/:userId/offers` | Excluded, **even when `userId` is the caller** |
| `GET /v1/offer/search/buy` | Excluded |
| `GET /v1/offer/search/nostr` | Excluded |
| `GET /v1/market/offers/stats` | Not counted |

To find the user's own unfinished offers, use `ownOffers=true`.

---

## 5. Trading against a Buy Offer

These reject an offer with a missing or invalid key/proof:

- `POST /v069/buyOffer/:buyOfferId/tradeRequestPerformed`
- `POST /v069/buyOffer/:buyOfferId/performInstantTrade`

| HTTP | `error` |
| --- | --- |
| 401 | `Buy Offer does not have a valid public key` |

`GET /v069/buyOffer/:buyOfferId/canPerformInstantTrade` returns
`{ "result": false }` in that case.

Sellers should rarely hit this because such offers are hidden, but it can happen
with a stale link. Show a generic "offer unavailable" message.

---

## 6. Push notifications

`offer.newBuyOfferMatchesPreferences` is now sent only after the key has been
submitted. No client change is needed.

---

## 7. `GET /v1/user/me` — `whitelisted`

The response includes a boolean `whitelisted`. It is only returned to the user
themselves; `GET /v1/user/:userId` and the `user` embedded in offers never
include it.

Use it (together with `kyc`) wherever the client needs to know that the user is
exempt from the trade-history requirement.

---

## 8. Acceptance checklist

- [ ] `POST /v069/buyOffer` sends the number `version: 2`.
- [ ] The creation response is read as `{ "ids": [...] }`, not as an offer.
- [ ] A dedicated, recoverable key is used per offer, and a key is submitted for
      every id in `ids`.
- [ ] Both signatures use the exact messages, the full user id, single SHA-256
      and 64-byte compact encoding.
- [ ] A test signs known inputs and checks the produced messages and encoding.
- [ ] The key is submitted right after creation; failures can be retried with
      the same key.
- [ ] `Public key already submitted` on retry is treated as success after a
      re-fetch.
- [ ] Own offers with `publicKey: null` show as unpublished, with finish and
      delete actions.
- [ ] Ineligible users see the eligibility error, and old-version handling still
      works.
- [ ] Nothing assumes `publicKey` is present on other users' offers.
- [ ] 404 on another user's offer is handled gracefully.
