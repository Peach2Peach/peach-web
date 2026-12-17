// ─── TRADE STATUS CONFIGURATION ──────────────────────────────────────────────
// Single source of truth for all TradeStatus values from the Peach API.
// Used by: trade-execution, trades-dashboard
//
// Status chip colours — 3 categories:
//   Orange (var(--primary-mild) / var(--primary-dark)) = action required
//   Yellow (var(--warning-soft) / var(--warning)) = warning, attention requested
//   Grey   (var(--black-5) / var(--black-65)) = pending, no action required
// Plus: green for completed, red for disputes/cancellation
//
// All values from mobile app TradeStatus type — no invented statuses.
// ─────────────────────────────────────────────────────────────────────────────

export const STATUS_CONFIG = {
  // ── Pending (offer stage) ──
  searchingForPeer:    { label: "Waiting for trade request",   bg: "var(--black-5)", color: "var(--black-65)", action: false },
  waitingForTradeRequest:{ label: "Waiting for trade request", bg: "var(--black-5)", color: "var(--black-65)", action: false },
  offerHidden:         { label: "Offer Hidden",          bg: "var(--black-5)", color: "var(--black-65)", action: false },
  offerHiddenWithMatchesAvailable: { label: "Hidden (Requests)", bg: "var(--primary-mild)", color: "var(--primary-dark)", action: true },
  hasMatchesAvailable: { label: "Select request",        bg: "var(--primary-mild)", color: "var(--primary-dark)", action: true  },
  acceptTradeRequest:  { label: "Accept Trade Request",  bg: "var(--primary-mild)", color: "var(--primary-dark)", action: true  },
  // Client-side status, not sent by the API: own Buy Offer with `publicKey: null`.
  awaitingMobileConfirmation: { label: "Waiting for confirmation on mobile app", bg: "var(--primary-mild)", color: "var(--primary-dark)", action: true },

  // ── Active (contract stage) ──
  createEscrow:        { label: "Create Escrow",         bg: "var(--warning-soft)", color: "var(--warning)", action: true  },
  fundEscrow:          { label: "Fund Escrow",           bg: "var(--warning-soft)", color: "var(--warning)", action: true  },
  waitingForFunding:   { label: "Waiting for Funding",   bg: "var(--black-5)", color: "var(--black-65)", action: false },
  escrowWaitingForConfirmation: { label: "Transaction Pending", bg: "var(--black-5)", color: "var(--black-65)", action: false },
  fundingAmountDifferent:{ label: "Wrong Amount Funded",  bg: "var(--warning-soft)", color: "var(--warning)", action: true  },
  paymentRequired:     { label: "Make Payment",           bg: "var(--primary-mild)", color: "var(--primary-dark)", action: true  },
  confirmPaymentRequired:{ label: "Confirm Payment",     bg: "var(--primary-mild)", color: "var(--primary-dark)", action: true  },
  releaseEscrow:       { label: "Release Escrow",        bg: "var(--primary-mild)", color: "var(--primary-dark)", action: true  },
  paymentTooLate:      { label: "Not Paid in Time",      bg: "var(--warning-soft)", color: "var(--warning)", action: true  },
  payoutPending:       { label: "Payout Pending",        bg: "var(--black-5)", color: "var(--black-65)", action: false },
  // escrow v4: the buyer won the dispute and takes the coins (phone signs)
  claimEscrowRequired: { label: "Receive Bitcoin",       bg: "var(--primary-mild)", color: "var(--primary-dark)", action: true  },
  rateUser:            { label: "Rate Counterparty",     bg: "var(--primary-mild)", color: "var(--primary-dark)", action: true  },
  dispute:             { label: "Dispute",               bg: "var(--error-bg)", color: "var(--error)", action: true  },
  disputeWithoutEscrowFunded: { label: "Dispute",        bg: "var(--error-bg)", color: "var(--error)", action: true  },
  confirmCancelation:  { label: "Cancel Requested",       bg: "var(--error-bg)", color: "var(--error)", action: true  },

  // ── Finished ──
  tradeCompleted:      { label: "Completed",             bg: "var(--success-bg)", color: "var(--success)", action: false },
  offerCanceled:       { label: "Offer Cancelled",       bg: "var(--black-5)", color: "var(--black-65)", action: false },
  tradeCanceled:       { label: "Trade Cancelled",       bg: "var(--black-5)", color: "var(--black-65)", action: false },
  fundingExpired:      { label: "Funding Expired",       bg: "var(--black-5)", color: "var(--black-65)", action: false },
  wrongAmountFundedOnContract: { label: "Wrong Amount",  bg: "var(--warning-soft)", color: "var(--warning)", action: false },
  wrongAmountFundedOnContractRefundWaiting: { label: "Refund Pending", bg: "var(--black-5)", color: "var(--black-65)", action: false },

  // ── Refund-related ──
  refundAddressRequired:     { label: "Refund Address Needed", bg: "var(--primary-mild)", color: "var(--primary-dark)", action: true  },
  refundOrReviveRequired:    { label: "Refund or Re-publish",      bg: "var(--warning-soft)", color: "var(--warning)", action: true  },
  refundTxSignatureRequired: { label: "Sign Refund",           bg: "var(--primary-mild)", color: "var(--primary-dark)", action: true  },
  // Client-side status, not sent by the API: see isWaitingForBuyerRefund().
  waitingForBuyerRefund:     { label: "Waiting for buyer refund", bg: "var(--black-5)", color: "var(--black-65)", action: false },
};

// Direction-aware fused labels for the trade-execution header pill.
// Used ONLY by trade-execution/index.jsx — dashboard pills keep the
// existing direction-badge + StatusChip rendering.
// Pill colour/background still come from STATUS_CONFIG[status]; only
// the text differs. Falls back to STATUS_CONFIG[status].label if no
// fused entry exists.
export const FUSED_STATUS_LABEL = {
  // ── Finished ──
  tradeCompleted:  { buy: "Purchase completed",   sell: "Sale completed" },
  tradeCanceled:   { buy: "Purchase cancelled",   sell: "Sale cancelled" },
  offerCanceled:   { buy: "Offer cancelled",      sell: "Offer cancelled" },
  fundingExpired:  { buy: "Funding expired",      sell: "Funding expired" },
  wrongAmountFundedOnContract:              { buy: "Wrong amount — refunded", sell: "Wrong amount — refunded" },
  wrongAmountFundedOnContractRefundWaiting: { buy: "Refund pending",          sell: "Refund pending" },

  // ── Active (contract stage) ──
  fundEscrow:                   { buy: "Purchase — awaiting escrow",      sell: "Sale — fund escrow" },
  waitingForFunding:            { buy: "Purchase — waiting for funding",  sell: "Sale — waiting for funding" },
  escrowWaitingForConfirmation: { buy: "Purchase — escrow pending",       sell: "Sale — escrow pending" },
  fundingAmountDifferent:       { buy: "Wrong amount funded",             sell: "Wrong amount funded" },
  paymentRequired:              { buy: "Purchase — make payment",         sell: "Sale — awaiting payment" },
  confirmPaymentRequired:       { buy: "Purchase — payment sent",         sell: "Sale — confirm payment" },
  releaseEscrow:                { buy: "Purchase — awaiting release",     sell: "Sale — release escrow" },
  paymentTooLate:               { buy: "Purchase — not paid in time",     sell: "Sale — not paid in time" },
  payoutPending:                { buy: "Purchase — payout pending",       sell: "Sale — payout pending" },
  claimEscrowRequired:          { buy: "Purchase — receive the bitcoin",  sell: "Sale — payout pending" },
  rateUser:                     { buy: "Purchase — rate seller",          sell: "Sale — rate buyer" },

  // ── Dispute / cancel-in-flight ──
  dispute:                    { buy: "Purchase — dispute",          sell: "Sale — dispute" },
  disputeWithoutEscrowFunded: { buy: "Purchase — dispute",          sell: "Sale — dispute" },
  confirmCancelation:         { buy: "Purchase — cancel requested", sell: "Sale — cancel requested" },

  // ── Refund-related (sell-side in practice; both sides covered for safety) ──
  refundAddressRequired:     { buy: "Refund address needed", sell: "Refund address needed" },
  refundOrReviveRequired:    { buy: "Refund or republish",   sell: "Refund or republish" },
  refundTxSignatureRequired: { buy: "Sign refund",           sell: "Sign refund" },
  waitingForBuyerRefund:     { buy: "Waiting for buyer refund", sell: "Waiting for buyer refund" },
};

// Statuses that represent a finished state → Trade History tab
// Note: wrongAmountFundedOnContractRefundWaiting is only finished from the
// buyer's perspective (the seller still has an in-flight refund). The
// buyer-side exception is applied in trades-dashboard's bucketing filter,
// not here, so this Set stays seller-correct.
// wrongAmountFundedOnContract is the terminal "refund completed" state for
// both sides, so it lives in this Set.
export const FINISHED_STATUSES = new Set([
  "tradeCompleted", "offerCanceled", "tradeCanceled", "fundingExpired",
  "wrongAmountFundedOnContract",
]);

// Statuses that represent a pending/open offer → Pending Offers tab
export const PENDING_STATUSES = new Set([
  "fundEscrow",
  "awaitingMobileConfirmation",
  "searchingForPeer", "waitingForTradeRequest",
  "hasMatchesAvailable", "acceptTradeRequest",
  "offerHidden", "offerHiddenWithMatchesAvailable",
  "escrowWaitingForConfirmation",
]);

// Sell-side states where the user still has work to do to complete a refund
// (or republish). Unambiguous — these never describe a terminal/refunded state.
// Used to bucket these items into Pending Offers instead of Active/History.
// Deliberately excludes tradeCanceled/offerCanceled, which are ambiguous
// (in-flight vs terminal) and would over-match historical cancelled offers.
export const REFUND_ACTION_PENDING_STATUSES = new Set([
  "refundOrReviveRequired",
  "refundAddressRequired",
  "refundTxSignatureRequired",
]);

// Resolves the right display status for sell-side cancelled contracts.
// Distinguishes "needs refund or republish" (escrow was funded but the
// trade was cancelled) from "cancelled before escrow funded" (no action
// available). Two positive signals:
//   - `tradeStatusNew === "refundOrReviveRequired"` from /contracts/summary
//   - `escrowFundingTimeLimitExpired === false` from /contract/:id
// Without either, we return the raw status (default-conservative).
// Buyer-escrow contracts (escrowVersion 3) live in the buyer's escrow, so when
// the buyer cancels it is the buyer who refunds — the seller can only wait.
// The server still reports the seller-side refund statuses for these.
export function isWaitingForBuyerRefund(c, isSell) {
  const ts = c.tradeStatus ?? c.status;
  return (
    isSell &&
    Number(c.escrowVersion) === 3 &&
    c.canceledBy === "buyer" &&
    (ts === "refundTxSignatureRequired" ||
      ts === "refundOrReviveRequired" ||
      c.tradeStatusNew === "refundOrReviveRequired")
  );
}

export function deriveDisplayStatus(c) {
  const ts = c.tradeStatus ?? c.status;
  const isSell = c.direction === "sell" || c.type === "ask";
  if (!isSell) return ts;

  if (isWaitingForBuyerRefund(c, isSell)) return "waitingForBuyerRefund";

  // Hard bail: seller never funded escrow — nothing to refund, nothing to revive.
  if (c.escrowFundingTimeLimitExpired) return ts;

  // /contract/:id can return refundOrReviveRequired directly.
  if (ts === "refundOrReviveRequired") return ts;

  // /contracts/summary signals next-required-action via tradeStatusNew.
  if (c.tradeStatusNew === "refundOrReviveRequired") {
    return "refundOrReviveRequired";
  }

  // /contract/:id alternates between tradeCanceled and refundOrReviveRequired
  // for action-needed contracts. When escrowFundingTimeLimitExpired is
  // explicitly false (escrow was funded in time), normalize so polling
  // doesn't flicker.
  if (ts === "tradeCanceled" && c.escrowFundingTimeLimitExpired === false) {
    return "refundOrReviveRequired";
  }

  return ts;
}

// Trade lifecycle steps in order (used by HorizontalStepper in trade execution)
export const LIFECYCLE = [
  { id: "fundEscrow",              label: "Accepted",       desc: "Offers paired, awaiting escrow" },
  { id: "paymentRequired",         label: "Escrow Funded",  desc: "Bitcoin locked in escrow" },
  { id: "confirmPaymentRequired",  label: "Payment Sent",   desc: "Buyer marked fiat as sent — seller reviewing" },
  { id: "tradeCompleted",          label: "Completed",      desc: "Bitcoin released, trade closed" },
];
