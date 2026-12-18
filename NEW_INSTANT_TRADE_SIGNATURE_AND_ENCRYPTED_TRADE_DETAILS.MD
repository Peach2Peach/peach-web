# Web app port: encrypted trade details and instant trade declaration

This covers the client changes the mobile app made for two new server features, so the web app can do the same. It also covers one small UI change on the trade request screen.

1. **Encrypted trade details (buyer):** a regular trade request on a sell offer now carries PGP-encrypted, signed trade details.
2. **Instant trade declaration (seller):** each sell offer gets a signature that states whether it is instant trade.


The server-side contract is in `peach-server/docs/SELL_OFFER_TRADE_DETAILS_AND_INSTANT_TRADE_DECLARATION.md`. Mobile source files are named in each section for reference.

---

## 1. Encrypted trade details on a trade request (buyer)

**Applies to:** `POST /v069/sellOffer/:sellOfferId/tradeRequestPerformed`, the regular trade request to a **sell** offer.

**Doesn't apply to:** instant trades (`performInstantTrade`), which don't send these fields. Trade requests to buy offers don't either.

### New body fields

Both are **required** by the server. They are added next to the existing fields (`paymentMethod`, `currency`, `paymentDataHashed`, `paymentDataEncrypted`, …).

| field | content |
| --- | --- |
| `encryptedTradeDetails` | Armored PGP message of the plaintext below, encrypted to **all of the seller's** PGP public keys (`offer.user.pgpPublicKeys[].publicKey`). |
| `encryptedTradeDetailsBuyerSignature` | Armored **detached** PGP signature over the **same plaintext**, made with the buyer's own PGP private key. |

The message is encrypted to the seller only, so the buyer can't decrypt it later. That's intended.

### Plaintext

`JSON.stringify` of an object with the keys **in exactly this order**:

```json
{
  "buyer": "<buyer user id / public key>",
  "seller": "<seller user id / public key>",
  "offerId": 52,
  "paymentMethod": "wise",
  "amount": "30000",
  "price": 16.6,
  "premium": 1.5,
  "currency": "EUR"
}
```

| key | type | value |
| --- | --- | --- |
| `buyer` | string | The logged-in user's id, which is their public key. |
| `seller` | string | `offer.user.id`. |
| `offerId` | **number** | `Number(sellOffer.id)`, the raw numeric id, not the `P-34` hex display form. |
| `paymentMethod` | string | The selected payment data's `type`. |
| `amount` | **string** | `String(sellOffer.amount)`, in sats. |
| `price` | number | The estimate shown to the buyer, in the selected currency (see below). It doesn't need to match the server's price exactly. |
| `premium` | number | `sellOffer.premium`, in percent (e.g. `1.5`). |
| `currency` | string | The selected currency code. |

**Price:**

```
price = round(marketPrice[currency] * amountSats * (1 + premium / 100) / 100_000_000, 2)
```

This is the same value the trade request screen shows. Mobile uses `getOfferPrice({ amount, premium, prices, currency })`. If no market price is available for the currency, don't send the request.

### Implementation sketch (openpgp.js)

```ts
const plaintext = JSON.stringify({
  buyer: selfUser.id,
  seller: offerOwner.id,
  offerId: Number(sellOffer.id),
  paymentMethod: selectedPaymentData.type,
  amount: String(sellOffer.amount),
  price,
  premium: sellOffer.premium,
  currency: selectedCurrency,
});

const message = await openpgp.createMessage({ text: plaintext });
const sellerKeys = await Promise.all(
  offerOwner.pgpPublicKeys.map(({ publicKey }) =>
    openpgp.readKey({ armoredKey: publicKey }),
  ),
);
if (sellerKeys.length === 0) throw Error("Seller has no PGP public keys");

const encryptedTradeDetails = await openpgp.encrypt({
  message,
  encryptionKeys: sellerKeys,
}); // armored by default

const encryptedTradeDetailsBuyerSignature = await openpgp.sign({
  message,
  signingKeys: myPrivateKey,
  detached: true,
}); // armored by default
```

### Server errors (`401`)

| `error` | cause |
| --- | --- |
| `encryptedTradeDetails and encryptedTradeDetailsBuyerSignature are required` | A field is missing. |
| `encryptedTradeDetails must be encrypted to a PGP key of the seller` | The seller isn't a recipient. |
| `Invalid encryptedTradeDetails signature` | The signature wasn't made by one of the buyer's declared keys. |

**Mobile reference:** `src/views/peach069/helpers/createEncryptedTradeDetails.ts` and `performTradeRequestFunction` in `src/views/peach069/ExpressBuyTradeRequestToSellOffer.tsx`.

---

## 2. Instant trade declaration (seller)

The seller signs a fixed sentence per sell offer. The server builds the same sentence and verifies the signature, so the client only sends the signature.

### Sentence

```
I, user <peachId>, declare that the offer with id <offerId> is instant trade
I, user <peachId>, declare that the offer with id <offerId> is NOT instant trade
```

- `<peachId>` is `peach` + the first 8 characters of the user id, e.g. `peach0254fc4a`. This is the same as in the release address message.
- `<offerId>` is the raw numeric offer id, e.g. `52`. Don't use the `P-34` hex form.

### ⚠️ How "is instant trade" is decided

Use the server's rule exactly, or the server rejects the signature with `Invalid instant trade declaration signature`:

> **An offer is instant trade if at least one entry in `offer.paymentData` has a truthy `encrypted` field.**

```ts
const isInstantTradeSellOffer = (offer) =>
  Object.values(offer.paymentData ?? {}).some((d) => !!d?.encrypted);
```

**Don't** use `!!offer.instantTradeCriteria`. The server returns a criteria object even when instant trade is off (`{"minReputation":0,"badges":[],"minTrades":0}`). Mobile had exactly this bug: it signed "is instant trade" for a non-instant offer and got rejected.

### Signature

This is the same format as `peachUserSignature`:

- Key: the Peach ID key (the user id is its public key). On mobile this is the account wallet derived at `m/48'/0'/0'/0'` on mainnet, `m/48'/1'/0'/0'` on testnet/regtest.
- `ECDSA_secp256k1(sha256(utf8(sentence)))`, in compact 64-byte `r || s` form, hex encoded (128 hex characters).
- Reuse whatever the web app already uses to produce `peachUserSignature`.

### Endpoint

```
POST /v069/sellOffer/:sellOfferId/instantTradeSignature
{ "instantTradeSignature": "<128 hex chars>" }
```

| response | meaning |
| --- | --- |
| `200 { "success": true }` | Stored. Sending it again overwrites it. |
| `404` | The caller isn't the offer owner. |
| `401` | The offer is neither online nor waiting for escrow funding, **or** `{"error":"Invalid instant trade declaration signature"}`. |

The signature is accepted while the offer is still waiting for its escrow to be funded, so it can be sent right after creation.

### Reading it back

The owner sees `instantTradeSignature: string | null` on:

- `GET /v069/sellOffer/:sellOfferId`
- `GET /v069/sellOffer`
- `GET /v1/offer/:offerId/details`

`null` means it hasn't been declared yet. If the field is **absent** (an older server), the client shouldn't send anything.

### Submission helper

Write one helper that every call site uses:

- Input: the offer (`id` + `paymentData`). It decides instant trade itself with the rule above, so callers can't disagree.
- Tries once plus **4 retries, 1 second apart** (5 attempts in total). It stops on `success: true`.
- It **never throws**. It logs each failure with the server error and the signed sentence (very useful for debugging mismatches), and returns `true`/`false`.

**Mobile reference:** `src/utils/offer/submitInstantTradeSignature.ts`, `src/utils/offer/isInstantTradeSellOffer.ts`, `src/utils/account/getInstantTradeDeclarationMessage.ts`.

### When to send it

| # | When | Details |
| --- | --- | --- |
| 1 | **Right after creating sell offer(s)** | Once per created offer id (multi-offers return an array). Decide instant trade from the `paymentData` **you just sent** in the create request, not from the response. **Don't wait** for the result: the offers already exist, so failures and retries must not block or abort the escrow/funding flow. |
| 2 | **Sell offer "fund escrow" screen** | Only the sell offer's funding screen, not the contract's. If the loaded offer has `instantTradeSignature === null`, submit it. For multi-offers, do the same for the other offers in the group. |
| 3 | **Seller's "browse trade requests on my sell offer" screen** | That screen already polls `GET /v069/sellOffer/:id`. If `instantTradeSignature === null`, submit it. |
| 4 | **After republishing a sell offer** | Republish returns a `newOfferId`. Fetch that offer (`GET /v069/sellOffer/:newOfferId`). If it has no signature yet, submit one based on **its** `paymentData`. Don't wait for the result, and a failure must not fail the republish. |

For #2 and #3: submit **at most once per offer while the screen is open**. Both screens poll, so without a guard (mobile keeps a `Set` of attempted ids) every poll would start a new retry chain.

**Mobile reference:** `src/hooks/useSubmitMissingInstantTradeSignature.ts`, plus the calls in `usePostSellOffer.ts`, `FundEscrow.tsx`, `BrowseTradeRequestsToMySellOffer.tsx` and `useRepublishOffer.tsx`.

### Enforcement (server)

While the server env flag `ENFORCE_INSTANT_TRADE_DECLARATION_SIGNATURE` is `true`, trade requests and instant trades on offers without a valid declaration are rejected (`This Sell Offer has no valid instant trade declaration`). It's off by default. The call sites above keep existing and new offers declared before it gets turned on.

---


## Checklist

- [ ] Trade request to a sell offer sends `encryptedTradeDetails` + `encryptedTradeDetailsBuyerSignature`. Instant trade is unchanged.
- [ ] The plaintext key order and types match (`offerId` number, `amount` string).
- [ ] The message is encrypted to all of the seller's PGP keys. The signature is detached and armored, from the buyer's key.
- [ ] The instant trade rule is the encrypted `paymentData` rule, **not** `instantTradeCriteria`.
- [ ] The declaration uses the numeric offer id, `peach` + first 8 chars of the user id, and a 128-hex compact ECDSA signature over sha256.
- [ ] The declaration is sent after create (not awaited), on the sell offer fund escrow screen, on the browse trade requests screen, and after republish.
- [ ] 4 retries, 1 s apart. It never throws, and logs the server error and the signed sentence.
- [ ] Screens submit at most once per offer while open, and only when `instantTradeSignature === null`.

