// ─── TRADE EXECUTION — SUB-COMPONENTS ────────────────────────────────────────
// Extracted from peach-trade-execution.jsx to keep the main file navigable.
// All components are used only by the trade-execution screen.
// ─────────────────────────────────────────────────────────────────────────────
import { useState, useEffect, useRef, Children } from "react";
import { useNavigate } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { SatsAmount } from "../../components/BitcoinAmount.jsx";
import {
  isSystemMessageKey,
  resolveSystemMessage,
} from "../../data/chatSystemMessages.js";
import { relTime, formatTradeId, truncateAddress } from "../../utils/format.js";
import { getTradeBreakdown } from "../../utils/tradeBreakdown.js";
import { getTransactionHex } from "../../utils/esplora.js";
import {
  getFieldMeta,
  methodDisplayName,
  humanizeId,
} from "../../data/paymentMethodMeta.js";
import ConfirmModal from "../../components/ConfirmModal.jsx";
import InfoPopup, { InfoDot } from "../../components/InfoPopup.jsx";
import MobilePendingButton from "../../components/MobilePendingButton.jsx";

// ─── ICONS ────────────────────────────────────────────────────────────────────
export const IconBack = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
  >
    <polyline points="10,3 5,8 10,13" />
  </svg>
);
export const IconSend = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <line x1="14" y1="2" x2="6" y2="10" />
    <polygon points="14,2 9,14 6,10 2,7" fill="currentColor" stroke="none" />
  </svg>
);
export const IconLock = () => (
  <svg
    width="12"
    height="12"
    viewBox="0 0 12 12"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
  >
    <rect x="2" y="5.5" width="8" height="5.5" rx="1.5" />
    <path d="M4 5.5V3.5a2 2 0 0 1 4 0v2" />
  </svg>
);
export const IconCopy = () => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 14 14"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
  >
    <rect x="4" y="4" width="8" height="8" rx="1.5" />
    <path d="M2 9.5V2.5a1 1 0 0 1 1-1h7" />
  </svg>
);
export const IconCheck = () => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 14 14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
  >
    <polyline points="2,7 5.5,10.5 12,4" />
  </svg>
);
export const IconAlert = () => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 14 14"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
  >
    <path d="M7 2L1 12h12L7 2z" />
    <line x1="7" y1="6" x2="7" y2="9" />
    <circle cx="7" cy="11" r=".5" fill="currentColor" />
  </svg>
);
const IconInfo = () => (
  <svg
    width="12"
    height="12"
    viewBox="0 0 12 12"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
  >
    <circle cx="6" cy="6" r="5" />
    <line x1="6" y1="5.5" x2="6" y2="8.5" />
    <circle cx="6" cy="3.6" r=".6" fill="currentColor" stroke="none" />
  </svg>
);
export const IconClock = () => (
  <svg
    width="13"
    height="13"
    viewBox="0 0 13 13"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
  >
    <circle cx="6.5" cy="6.5" r="5" />
    <path d="M6.5 3.5v3l2 1.5" />
  </svg>
);
const IconQR = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
  >
    <rect x="1" y="1" width="5" height="5" rx="1" />
    <rect x="10" y="1" width="5" height="5" rx="1" />
    <rect x="1" y="10" width="5" height="5" rx="1" />
    <rect
      x="2.5"
      y="2.5"
      width="2"
      height="2"
      fill="currentColor"
      stroke="none"
    />
    <rect
      x="11.5"
      y="2.5"
      width="2"
      height="2"
      fill="currentColor"
      stroke="none"
    />
    <rect
      x="2.5"
      y="11.5"
      width="2"
      height="2"
      fill="currentColor"
      stroke="none"
    />
    <line x1="10" y1="10" x2="10" y2="10" />
    <line x1="13" y1="10" x2="15" y2="10" />
    <line x1="10" y1="13" x2="10" y2="15" />
    <line x1="13" y1="13" x2="15" y2="15" />
  </svg>
);
const IconThumbUp = () => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 18 18"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M6 9l2-5c.5-1.5 2-1.5 2.5 0L11 7h3.5a1 1 0 0 1 1 1.2l-1 5a1 1 0 0 1-1 .8H7a1 1 0 0 1-1-1V9z" />
    <path d="M6 9H4a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h2" />
  </svg>
);
const IconThumbDown = () => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 18 18"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M12 9l-2 5c-.5 1.5-2 1.5-2.5 0L7 11H3.5a1 1 0 0 1-1-1.2l1-5a1 1 0 0 1 1-.8H11a1 1 0 0 1 1 1V9z" />
    <path d="M12 9h2a1 1 0 0 1 1-1V4a1 1 0 0 0-1-1h-2" />
  </svg>
);
const IconDispute = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
  >
    <circle cx="8" cy="8" r="6.5" />
    <line x1="8" y1="5" x2="8" y2="8.5" />
    <circle cx="8" cy="11" r=".6" fill="currentColor" stroke="none" />
  </svg>
);
const IconChevronDown = () => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 14 14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
  >
    <polyline points="3,5 7,9 11,5" />
  </svg>
);
const IconChevronUp = () => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 14 14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
  >
    <polyline points="3,9 7,5 11,9" />
  </svg>
);

// ─── BUYER: PAYOUT ADDRESS DROPDOWN ──────────────────────────────────────────
// Replaces the previous toggle. Shows "Receive bitcoin to:" with a dropdown
// to pick between the Peach wallet and the user's saved custom payout address.
// When no custom address is saved, the second option redirects the user to
// Settings via the parent's setup popup (onRequestSetup). The selection is
// the buyer's final confirmation — sliding "I've sent the payment" submits
// the chosen address directly with no follow-up modal.
export function BuyerPayoutAddressSelect({
  selection,
  onChange,
  savedAddress,
  onRequestSetup,
}) {
  const navigate = useNavigate();
  const [showInfo, setShowInfo] = useState(false);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  const hasSaved = !!savedAddress?.address;
  const customLabel = hasSaved
    ? savedAddress.label
      ? `${savedAddress.label} — ${truncateAddress(savedAddress.address)} (custom)`
      : `${truncateAddress(savedAddress.address)} (custom)`
    : null;
  const currentLabel =
    selection === "custom" && hasSaved ? customLabel : "Peach Wallet";

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target))
        setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const optionStyle = (active) => ({
    padding: "8px 12px",
    cursor: "pointer",
    fontSize: ".82rem",
    fontWeight: 600,
    color: active ? "var(--primary)" : "var(--black)",
    background: active ? "var(--primary-mild)" : "transparent",
    whiteSpace: "nowrap",
  });

  return (
    <>
      {showInfo && (
        <InfoPopup
          title="Receive bitcoin to"
          onClose={() => setShowInfo(false)}
        >
          <p className="ip-text">
            Choose where to receive the bitcoin from this trade — your in-app
            Peach wallet, or a custom Bitcoin address you've saved in Settings.
          </p>
          <p className="ip-text">
            You can add or change your custom address from Settings →{" "}
            <button
              type="button"
              onClick={() => {
                setShowInfo(false);
                navigate("/settings", {
                  state: { openSection: "payout" },
                });
              }}
              style={{
                border: "none",
                background: "transparent",
                padding: 0,
                color: "var(--primary)",
                fontFamily: "inherit",
                fontWeight: 700,
                fontSize: "inherit",
                cursor: "pointer",
                textDecoration: "underline",
              }}
            >
              Custom Payout Address
            </button>
            .
          </p>
        </InfoPopup>
      )}
      <div
        ref={wrapRef}
        style={{
          background: "var(--surface)",
          border: "1px solid var(--black-10)",
          borderRadius: 12,
          padding: "12px 14px",
          marginBottom: 12,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          position: "relative",
        }}
      >
        <div
          style={{ display: "flex", alignItems: "center", gap: 4, minWidth: 0 }}
        >
          <span
            style={{
              fontSize: ".88rem",
              fontWeight: 700,
              color: "var(--black)",
            }}
          >
            Receive bitcoin to:
          </span>
          <InfoDot
            ariaLabel="About receive address"
            onClick={() => setShowInfo(true)}
          />
        </div>
        <div style={{ position: "relative", flexShrink: 0 }}>
          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
            style={{
              border: "none",
              background: "transparent",
              padding: 0,
              display: "flex",
              alignItems: "center",
              gap: 6,
              color: "var(--black-65)",
              fontFamily: "inherit",
              fontWeight: 600,
              fontSize: ".82rem",
              cursor: "pointer",
              maxWidth: "60vw",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            <span
              style={{
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {currentLabel}
            </span>
            <span style={{ fontSize: ".7rem", opacity: 0.6 }}>▾</span>
          </button>
          {open && (
            <ul
              role="listbox"
              style={{
                position: "absolute",
                top: "calc(100% + 6px)",
                right: 0,
                minWidth: 220,
                background: "var(--surface)",
                border: "1px solid var(--black-10)",
                borderRadius: 10,
                boxShadow: "0 8px 24px rgba(0,0,0,.12)",
                padding: "6px 0",
                margin: 0,
                listStyle: "none",
                zIndex: 50,
              }}
            >
              <li
                role="option"
                aria-selected={selection === "peach"}
                onClick={() => {
                  onChange?.("peach");
                  setOpen(false);
                }}
                style={optionStyle(selection === "peach")}
              >
                Peach Wallet
              </li>
              {hasSaved ? (
                <li
                  role="option"
                  aria-selected={selection === "custom"}
                  onClick={() => {
                    onChange?.("custom");
                    setOpen(false);
                  }}
                  style={optionStyle(selection === "custom")}
                >
                  {customLabel}
                </li>
              ) : (
                <li
                  role="option"
                  aria-disabled="true"
                  onClick={() => {
                    setOpen(false);
                    onRequestSetup?.();
                  }}
                  style={{
                    padding: "8px 12px",
                    cursor: "pointer",
                    fontSize: ".8rem",
                    fontStyle: "italic",
                    color: "var(--primary)",
                    fontWeight: 600,
                  }}
                >
                  Add custom payout address in the settings
                </li>
              )}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}

// ─── HORIZONTAL STEPPER (bottom bar) ─────────────────────────────────────────
const STEPS_BY_ORIGIN = {
  buy: [
    { id: "fundEscrow", label: "Accepted", activeLabel: "Accepted" },
    {
      id: "paymentRequired",
      label: "Escrow Funded",
      activeLabel: "Funding Escrow",
    },
    {
      id: "confirmPaymentRequired",
      label: "Payment Sent",
      activeLabel: "Sending Payment",
    },
    { id: "tradeCompleted", label: "Completed", activeLabel: "Completed" },
  ],
  sell: [
    {
      id: "paymentRequired",
      label: "Escrow Funded",
      activeLabel: "Funding Escrow",
    },
    { id: "fundEscrow", label: "Accepted", activeLabel: "Accepted" },
    {
      id: "confirmPaymentRequired",
      label: "Payment Sent",
      activeLabel: "Sending Payment",
    },
    { id: "tradeCompleted", label: "Completed", activeLabel: "Completed" },
  ],
};

export function HorizontalStepper({
  status,
  statusWithoutDispute,
  originOfferType = "buy",
}) {
  const stepMap = {
    // Phase 1: Escrow funding in progress (Accepted milestone reached)
    createEscrow: 1,
    fundEscrow: 1,
    waitingForFunding: 1,
    escrowWaitingForConfirmation: 1,
    fundingAmountDifferent: 1,
    wrongAmountFundedOnContract: 1,
    wrongAmountFundedOnContractRefundWaiting: 1,
    fundingExpired: 1,
    // Phase 2: Buyer is paying (Escrow Funded milestone reached)
    paymentRequired: 2,
    paymentTooLate: 2,
    // Phase 3: Awaiting seller confirmation / final settlement
    confirmPaymentRequired: 3,
    releaseEscrow: 3,
    payoutPending: 3,
    claimEscrowRequired: 3,
    rateUser: 3,
    tradeCompleted: 3,
    // Dispute / cancellation — abort states, unchanged from prior behavior
    dispute: 2,
    disputeWithoutEscrowFunded: 0,
    confirmCancelation: 2,
    tradeCanceled: 2,
    offerCanceled: 0,
    refundAddressRequired: 2,
    refundOrReviveRequired: 2,
    refundTxSignatureRequired: 2,
    waitingForBuyerRefund: 2,
  };
  const isDispute =
    status === "dispute" || status === "disputeWithoutEscrowFunded";
  // When a dispute is open, prefer the underlying lifecycle status so the
  // stepper marks the correct step as aborted instead of the hardcoded fallback.
  const stepKey =
    isDispute && statusWithoutDispute ? statusWithoutDispute : status;
  const activeStep = stepMap[stepKey] ?? 0;
  const isAborted =
    isDispute ||
    status === "tradeCanceled" ||
    status === "confirmCancelation" ||
    status === "offerCanceled";
  const steps = STEPS_BY_ORIGIN[originOfferType] ?? STEPS_BY_ORIGIN.buy;

  return (
    <div className="h-stepper">
      {steps.map((s, i) => {
        const isFinalDone =
          i === steps.length - 1 && status === "tradeCompleted";
        // Last step is "active" but the trade isn't actually finished yet
        // (e.g. confirmPaymentRequired) — render it grey, not orange.
        const isFinalPending =
          i === steps.length - 1 &&
          i === activeStep &&
          !isFinalDone &&
          !isAborted;
        const isDone = i < activeStep || isFinalDone;
        const isActive =
          i === activeStep && !isAborted && !isFinalDone && !isFinalPending;
        const isAbortedStep = isAborted && i === activeStep;
        const dotColor = isDone
          ? "var(--success)"
          : isActive
            ? "var(--primary)"
            : isAbortedStep
              ? "var(--error)"
              : "var(--black-25)";
        const labelColor = isDone
          ? "var(--success)"
          : isActive
            ? "var(--black)"
            : isAbortedStep
              ? "var(--error)"
              : "var(--black-25)";
        const lineColor =
          i <= activeStep && !isAborted && !isFinalPending
            ? "var(--success)"
            : "var(--black-10)";

        return (
          <div key={s.id} className="h-step">
            {/* Left connector */}
            {i > 0 && (
              <div className="h-step-line" style={{ background: lineColor }} />
            )}
            {/* Dot */}
            <div
              className="h-step-dot"
              style={{
                background: dotColor,
                border:
                  isActive || isAbortedStep || isDone
                    ? "none"
                    : "2px solid var(--black-25)",
                boxShadow: isActive ? "0 0 0 3px var(--primary-mild)" : "none",
              }}
            >
              {isDone && (
                <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
                  <polyline
                    points="1,4 3,6 7,2"
                    stroke="white"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
              )}
            </div>
            {/* Label */}
            <div
              className="h-step-label"
              style={{
                color: labelColor,
                fontWeight: isActive || isFinalDone ? 700 : 500,
              }}
            >
              {isActive ? s.activeLabel : s.label}
            </div>
          </div>
        );
      })}
      {isAborted && (
        <div className="h-stepper-alert">
          <IconAlert />
          <span>
            {status === "dispute" || status === "disputeWithoutEscrowFunded"
              ? "Dispute open — mediator assigned"
              : status === "confirmCancelation"
                ? "Cancellation requested"
                : "Cancelled"}
          </span>
        </div>
      )}
    </div>
  );
}

// ─── PAYMENT DETAILS CARD ────────────────────────────────────────────────────
// Schema-driven: renders every real field present in the decrypted PM object,
// using getFieldMeta() for labels so create-PM and show-PM stay consistent.
// Skips envelope/meta keys (type, id, hashes, _variants, …).
const PM_META_KEYS = new Set([
  "type",
  "id",
  "hashes",
  "currencies",
  "country",
  "anonymous",
  "label",
  "name",
  "_variant",
  "_variants",
]);

// Field ids that deserve monospace treatment (long alphanumeric strings).
const MONO_FIELDS = new Set([
  "iban",
  "bic",
  "bankAccountNumber",
  "accountNumber",
  "ukSortCode",
  "lnurlAddress",
  "bitcoinAddress",
  "receiveAddress",
  "receiveAddressSolana",
  "receiveAddressTron",
  "receiveAddressEthereum",
]);

export function PaymentDetailsCard({
  details,
  compact = false,
  masked = false,
}) {
  const [copied, setCopied] = useState(null);

  function copy(val, key) {
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopied(key);
    setTimeout(() => setCopied(null), 1500);
  }

  // Derive rows from the raw decrypted PM object. Any non-meta key with a
  // non-empty string value becomes a row, labelled via getFieldMeta(). The
  // reference row, when present, comes through this loop via details.reference
  // — it's just a regular optional field.
  let rows = [];
  for (const [k, v] of Object.entries(details || {})) {
    if (PM_META_KEYS.has(k) || k.startsWith("_")) continue;
    if (typeof v !== "string" || !v.trim()) continue;
    const meta = getFieldMeta(k);
    rows.push({
      fid: k,
      label: meta.label || humanizeId(k),
      value: v,
      mono: MONO_FIELDS.has(k),
    });
  }

  const methodLabel = details?.type ? methodDisplayName(details.type) : "";

  if (compact) {
    const compactRows = [];
    if (methodLabel) {
      compactRows.push({
        fid: "_paidTo",
        label: "Paid to",
        value: methodLabel,
        mono: false,
      });
    }
    const refRow = rows.find((r) => r.fid === "reference");
    if (refRow) compactRows.push(refRow);
    rows = compactRows;
  }

  return (
    <div
      style={{
        background: "var(--bg)",
        border: "1.5px solid var(--black-10)",
        borderRadius: 12,
        overflow: "hidden",
        marginBottom: 16,
      }}
    >
      <div
        style={{
          background: "var(--primary-mild)",
          padding: "8px 14px",
          display: "flex",
          alignItems: "center",
          gap: 6,
          fontSize: ".72rem",
          fontWeight: 700,
          color: "var(--primary-dark)",
          textTransform: "uppercase",
          letterSpacing: ".05em",
        }}
      >
        <IconLock /> Payment Details{methodLabel ? ` — ${methodLabel}` : ""}
      </div>
      {rows.map((r) => (
        <div
          key={r.fid}
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "8px 14px",
            borderBottom: "1px solid var(--black-5)",
          }}
        >
          <div style={{ minWidth: 0, flex: 1 }}>
            <div
              style={{
                fontSize: ".68rem",
                color: "var(--black-65)",
                fontWeight: 600,
                textTransform: "uppercase",
                letterSpacing: ".04em",
              }}
            >
              {r.label}
            </div>
            <div
              style={{
                fontSize: ".85rem",
                fontWeight: 600,
                color: "var(--black)",
                fontFamily: r.mono && !masked ? "monospace" : "inherit",
                wordBreak: "break-all",
              }}
            >
              {masked ? "*****" : r.value}
            </div>
          </div>
          {!masked && (
            <button
              style={{
                border: "none",
                background: "transparent",
                cursor: "pointer",
                color: copied === r.fid ? "var(--success)" : "var(--black-65)",
                padding: 4,
                borderRadius: 6,
                transition: "color .2s",
                flexShrink: 0,
              }}
              onClick={() => copy(r.value, r.fid)}
              title="Copy"
            >
              {copied === r.fid ? <IconCheck /> : <IconCopy />}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

export function CollapsibleAddressSection({
  title,
  address,
  loading = false,
  error = null,
  emptyLabel = null,
  mempoolLinkLabel,
  onFirstExpand,
  warning = null,
  warningTone = "error",
}) {
  const [expanded, setExpanded] = useState(false);
  const [hasExpandedOnce, setHasExpandedOnce] = useState(false);
  const [copied, setCopied] = useState(false);

  function toggle() {
    const next = !expanded;
    setExpanded(next);
    if (next && !hasExpandedOnce) {
      setHasExpandedOnce(true);
      if (typeof onFirstExpand === "function") onFirstExpand();
    }
  }

  function copy() {
    if (!address) return;
    navigator.clipboard?.writeText(address).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="panel-section">
      <button
        type="button"
        className="panel-section-title"
        onClick={toggle}
        style={{
          background: "transparent",
          border: "none",
          padding: 0,
          width: "100%",
          cursor: "pointer",
          fontFamily: "inherit",
          color: "inherit",
        }}
      >
        {title}
        <svg
          width="10"
          height="10"
          viewBox="0 0 10 10"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{
            marginLeft: "auto",
            transition: "transform .15s",
            transform: expanded ? "rotate(90deg)" : "rotate(0deg)",
          }}
        >
          <path d="M3 1l4 4-4 4" />
        </svg>
      </button>

      {expanded && (
        <>
          {warning && (
            <div
              style={{
                color:
                  warningTone === "success" ? "var(--success)" : "var(--error)",
                fontWeight: 600,
                fontSize: ".78rem",
                marginBottom: 8,
              }}
            >
              {warning}
            </div>
          )}
          <div
            style={{
              background: "var(--black-5)",
              border: "1px solid var(--black-10)",
              borderRadius: 12,
              padding: "12px 14px",
              marginBottom: 16,
            }}
          >
            {loading && (
              <div style={{ fontSize: ".72rem", color: "var(--black-65)" }}>
                Loading…
              </div>
            )}
            {!loading && error && (
              <div style={{ fontSize: ".72rem", color: "var(--error)" }}>
                {error}
              </div>
            )}
            {!loading && !error && !address && emptyLabel && (
              <div
                style={{
                  fontSize: ".78rem",
                  fontWeight: 600,
                  color: "var(--black-65)",
                }}
              >
                {emptyLabel}
              </div>
            )}
            {!loading && !error && address && (
              <>
                <div
                  style={{
                    fontFamily: "monospace",
                    fontSize: ".72rem",
                    color: "var(--black)",
                    wordBreak: "break-all",
                    lineHeight: 1.5,
                    marginBottom: 6,
                  }}
                >
                  {address}
                </div>
                <button
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 5,
                    border: "1px solid var(--black-10)",
                    background: "var(--surface)",
                    borderRadius: 999,
                    fontFamily: "Baloo 2, cursive",
                    fontSize: ".72rem",
                    fontWeight: 700,
                    color: copied ? "var(--success)" : "var(--black-65)",
                    padding: "3px 10px",
                    cursor: "pointer",
                    transition: "color .2s",
                  }}
                  onClick={copy}
                >
                  {copied ? (
                    <>
                      <IconCheck /> Copied!
                    </>
                  ) : (
                    <>
                      <IconCopy /> Copy address
                    </>
                  )}
                </button>
              </>
            )}
          </div>
          {!loading && !error && address && (
            <div style={{ textAlign: "right", marginTop: -8 }}>
              <a
                href={`https://mempool.space/address/${address}`}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  fontSize: ".72rem",
                  fontWeight: 600,
                  color: "var(--black-65)",
                  textDecoration: "none",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                }}
                onMouseEnter={(e) =>
                  (e.currentTarget.style.color = "var(--primary)")
                }
                onMouseLeave={(e) =>
                  (e.currentTarget.style.color = "var(--black-65)")
                }
              >
                {mempoolLinkLabel}
                <svg
                  width="11"
                  height="11"
                  viewBox="0 0 11 11"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M2 9L9 2M9 2H5M9 2v4" />
                </svg>
              </a>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ─── GENERIC COLLAPSIBLE SECTION (title + chevron + children) ────────────────
export function CollapsibleSection({ title, defaultOpen = false, children }) {
  const [expanded, setExpanded] = useState(defaultOpen);
  return (
    <div className="panel-section">
      <button
        type="button"
        className="panel-section-title"
        onClick={() => setExpanded((v) => !v)}
        style={{
          background: "transparent",
          border: "none",
          padding: 0,
          width: "100%",
          cursor: "pointer",
          fontFamily: "inherit",
          color: "inherit",
        }}
      >
        {title}
        <svg
          width="10"
          height="10"
          viewBox="0 0 10 10"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{
            marginLeft: "auto",
            transition: "transform .15s",
            transform: expanded ? "rotate(90deg)" : "rotate(0deg)",
          }}
        >
          <path d="M3 1l4 4-4 4" />
        </svg>
      </button>
      {expanded && children}
    </div>
  );
}

// ─── DISPUTE FLOW ────────────────────────────────────────────────────────────
const DISPUTE_REASONS_BUYER = [
  { key: "noPayment.buyer", label: "I HAVEN'T RECEIVED BITCOIN" },
  { key: "unresponsive.buyer", label: "SELLER UNRESPONSIVE" },
  { key: "abusive", label: "ABUSIVE BEHAVIOUR" },
  { key: "other", label: "SOMETHING ELSE" },
];
const DISPUTE_REASONS_SELLER = [
  { key: "noPayment.seller", label: "I HAVEN'T RECEIVED PAYMENT" },
  { key: "unresponsive.seller", label: "BUYER UNRESPONSIVE" },
  { key: "abusive", label: "ABUSIVE BEHAVIOUR" },
  { key: "other", label: "SOMETHING ELSE" },
];

export function DisputeFlow({ tradeId, role, onClose, onSubmit }) {
  const [step, setStep] = useState(1); // 1=warning, 2=reason, 3=details
  const [reason, setReason] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  const reasons =
    role === "seller" ? DISPUTE_REASONS_SELLER : DISPUTE_REASONS_BUYER;
  const needsForm = reason.startsWith("noPayment.");
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const canConfirm = needsForm
    ? email.trim().length > 0 && emailValid && message.trim().length > 0
    : true;

  async function submitDispute(r, e, m) {
    setSubmitting(true);
    setSubmitError(null);
    try {
      const body = { reason: r };
      if (e) body.email = e;
      if (m) body.message = m;
      const ok = onSubmit ? await onSubmit(body) : true;
      if (ok) setSubmitted(true);
      else setSubmitError("Failed to open dispute. Please try again.");
    } catch (err) {
      setSubmitError(err.message || "Failed to open dispute.");
    }
    setSubmitting(false);
  }

  if (submitted) {
    return (
      <div
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 600,
          background: "rgba(43,25,17,.6)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 20,
        }}
      >
        <div
          style={{
            background: "var(--surface)",
            borderRadius: 16,
            padding: "32px 24px",
            maxWidth: 380,
            width: "100%",
            textAlign: "center",
            boxShadow: "0 20px 60px rgba(0,0,0,.25)",
            animation: "modalIn .18s ease",
          }}
        >
          <div style={{ fontSize: "2rem", marginBottom: 12 }}>✓</div>
          <div style={{ fontWeight: 800, fontSize: "1rem", marginBottom: 8 }}>
            Dispute opened
          </div>
          <div
            style={{
              fontSize: ".88rem",
              color: "var(--black-65)",
              marginBottom: 24,
              lineHeight: 1.6,
            }}
          >
            A Peach mediator has been assigned to your case and will be in touch
            soon.
          </div>
          <button
            style={{
              width: "100%",
              border: "none",
              background: "var(--error)",
              borderRadius: 999,
              fontFamily: "Baloo 2, cursive",
              fontWeight: 800,
              fontSize: ".9rem",
              color: "white",
              padding: "11px",
              cursor: "pointer",
            }}
            onClick={onClose}
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 600,
        background: "rgba(43,25,17,.6)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
      }}
    >
      {/* ── Step 1: Warning ── */}
      {step === 1 && (
        <div
          style={{
            background: "var(--surface)",
            borderRadius: 20,
            maxWidth: 400,
            width: "100%",
            boxShadow: "0 20px 60px rgba(0,0,0,.3)",
            animation: "modalIn .18s ease",
            overflow: "hidden",
          }}
        >
          <div style={{ padding: "24px 24px 20px" }}>
            <div
              style={{ fontWeight: 800, fontSize: "1.15rem", marginBottom: 16 }}
            >
              open dispute
            </div>
            <p
              style={{
                fontSize: ".9rem",
                color: "var(--black)",
                lineHeight: 1.65,
                marginBottom: 12,
              }}
            >
              This will request the intervention of a Peach employee to mediate
              between you and your counterpart.
            </p>
            <p
              style={{
                fontSize: ".9rem",
                color: "var(--black)",
                lineHeight: 1.65,
                marginBottom: 12,
              }}
            >
              Opening a dispute will reveal the chat and payment methods to
              Peach.
            </p>
            <p
              style={{
                fontSize: ".9rem",
                color: "var(--black)",
                lineHeight: 1.65,
              }}
            >
              Please only use this as a last resort.
            </p>
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              borderTop: "1px solid var(--black-10)",
              background: "var(--error)",
            }}
          >
            <button
              style={{
                flex: 1,
                border: "none",
                background: "transparent",
                display: "flex",
                alignItems: "center",
                gap: 8,
                fontFamily: "Baloo 2, cursive",
                fontWeight: 700,
                fontSize: ".9rem",
                color: "white",
                padding: "14px 20px",
                cursor: "pointer",
              }}
              onClick={() => setStep(2)}
            >
              <IconDispute /> open dispute
            </button>
            <div
              style={{
                width: 1,
                height: 24,
                background: "rgba(255,255,255,.25)",
              }}
            />
            <button
              style={{
                border: "none",
                background: "transparent",
                fontFamily: "Baloo 2, cursive",
                fontWeight: 700,
                fontSize: ".9rem",
                color: "white",
                padding: "14px 20px",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}
              onClick={onClose}
            >
              close{" "}
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: 18,
                  height: 18,
                  border: "1.5px solid rgba(255,255,255,.6)",
                  borderRadius: 4,
                  fontSize: ".7rem",
                }}
              >
                ✕
              </span>
            </button>
          </div>
        </div>
      )}

      {/* ── Step 2: Reason ── */}
      {step === 2 && (
        <div
          style={{
            background: "var(--bg)",
            borderRadius: 20,
            maxWidth: 400,
            width: "100%",
            boxShadow: "0 20px 60px rgba(0,0,0,.3)",
            animation: "modalIn .18s ease",
            padding: "40px 28px 32px",
          }}
        >
          <div
            style={{
              fontWeight: 800,
              fontSize: "1.2rem",
              marginBottom: 24,
              textAlign: "center",
            }}
          >
            what's up?
          </div>
          {submitting && (
            <div
              style={{
                textAlign: "center",
                fontSize: ".85rem",
                color: "var(--black-65)",
                padding: "20px 0",
              }}
            >
              Submitting...
            </div>
          )}
          {submitError && (
            <div
              style={{
                fontSize: ".78rem",
                color: "var(--error)",
                textAlign: "center",
                marginBottom: 10,
              }}
            >
              {submitError}
            </div>
          )}
          {!submitting && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {reasons.map((r) => (
                <button
                  key={r.key}
                  style={{
                    border:
                      reason === r.key
                        ? "2px solid var(--error)"
                        : "1.5px solid var(--black-25)",
                    background:
                      reason === r.key ? "var(--error-bg)" : "var(--surface)",
                    borderRadius: 999,
                    fontFamily: "Baloo 2, cursive",
                    fontWeight: 700,
                    fontSize: ".82rem",
                    letterSpacing: ".04em",
                    color:
                      reason === r.key ? "var(--error)" : "var(--black-75)",
                    padding: "13px 20px",
                    cursor: "pointer",
                    transition: "all .15s",
                    textAlign: "center",
                  }}
                  onClick={() => {
                    setReason(r.key);
                    if (r.key.startsWith("noPayment.")) {
                      setStep(3); // needs email + message form
                    } else {
                      submitDispute(r.key, null, null); // submit immediately
                    }
                  }}
                >
                  {r.label}
                </button>
              ))}
            </div>
          )}
          <button
            style={{
              marginTop: 20,
              background: "none",
              border: "none",
              fontFamily: "Baloo 2, cursive",
              fontSize: ".82rem",
              color: "var(--black-65)",
              cursor: "pointer",
              display: "block",
              margin: "20px auto 0",
            }}
            onClick={() => setStep(1)}
          >
            ← Back
          </button>
        </div>
      )}

      {/* ── Step 3: Details ── */}
      {step === 3 && (
        <div
          style={{
            background: "var(--bg)",
            borderRadius: 20,
            maxWidth: 400,
            width: "100%",
            boxShadow: "0 20px 60px rgba(0,0,0,.3)",
            animation: "modalIn .18s ease",
            padding: "40px 28px 32px",
          }}
        >
          <div
            style={{
              fontWeight: 800,
              fontSize: "1.1rem",
              marginBottom: 24,
              textAlign: "center",
            }}
          >
            dispute for trade {tradeId}
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 10,
              marginBottom: 24,
            }}
          >
            <input
              style={{
                border: `1.5px solid ${email.trim().length > 0 && !emailValid ? "var(--error)" : "var(--black-25)"}`,
                borderRadius: 12,
                background: "var(--surface)",
                fontFamily: "Baloo 2, cursive",
                fontSize: ".9rem",
                color: "var(--black)",
                padding: "12px 16px",
                outline: "none",
              }}
              placeholder="user@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onFocus={(e) => (e.target.style.borderColor = "var(--error)")}
              onBlur={(e) =>
                (e.target.style.borderColor =
                  email.trim().length > 0 && !emailValid
                    ? "var(--error)"
                    : "var(--black-25)")
              }
            />
            {email.trim().length > 0 && !emailValid && (
              <div
                style={{
                  fontSize: ".78rem",
                  color: "var(--error)",
                  marginTop: -4,
                  paddingLeft: 4,
                }}
              >
                Please enter a valid email address
              </div>
            )}
            <input
              style={{
                border: "1.5px solid var(--black-25)",
                borderRadius: 12,
                background: "var(--black-5)",
                fontFamily: "Baloo 2, cursive",
                fontSize: ".9rem",
                color: "var(--black-65)",
                padding: "12px 16px",
                outline: "none",
              }}
              value={(
                reasons.find((r) => r.key === reason)?.label ?? reason
              ).toLowerCase()}
              readOnly
            />
            <textarea
              style={{
                border: "1.5px solid var(--black-25)",
                borderRadius: 12,
                background: "var(--surface)",
                fontFamily: "Baloo 2, cursive",
                fontSize: ".9rem",
                color: "var(--black)",
                padding: "12px 16px",
                outline: "none",
                resize: "none",
                minHeight: 100,
                lineHeight: 1.5,
              }}
              placeholder="your message..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onFocus={(e) => (e.target.style.borderColor = "var(--error)")}
              onBlur={(e) => (e.target.style.borderColor = "var(--black-25)")}
            />
          </div>
          <button
            style={{
              width: "100%",
              border: "none",
              borderRadius: 999,
              fontFamily: "Baloo 2, cursive",
              fontWeight: 800,
              fontSize: ".9rem",
              color: "white",
              padding: "13px",
              background: canConfirm ? "var(--error)" : "var(--error-bg)",
              cursor: canConfirm ? "pointer" : "not-allowed",
              letterSpacing: ".06em",
              transition: "background .2s",
            }}
            disabled={!canConfirm || submitting}
            onClick={() => {
              if (canConfirm)
                submitDispute(reason, email.trim(), message.trim());
            }}
          >
            {submitting ? "SUBMITTING..." : "CONFIRM"}
          </button>
          {submitError && (
            <div
              style={{
                fontSize: ".78rem",
                color: "var(--error)",
                textAlign: "center",
                marginTop: 8,
              }}
            >
              {submitError}
            </div>
          )}
          <button
            style={{
              marginTop: 14,
              background: "none",
              border: "none",
              fontFamily: "Baloo 2, cursive",
              fontSize: ".82rem",
              color: "var(--black-65)",
              cursor: "pointer",
              display: "block",
              margin: "14px auto 0",
            }}
            onClick={() => setStep(2)}
          >
            ← Back
          </button>
        </div>
      )}
    </div>
  );
}

// ─── TRADING RULES CARD ───────────────────────────────────────────────────────
function TradingRulesCard({ disputeOpen, disabled, onOpenDispute }) {
  const [open, setOpen] = useState(false);

  return (
    <div
      style={{
        borderBottom: "1px solid var(--black-10)",
        background: "var(--warning-soft)",
        flexShrink: 0,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 18px",
        }}
      >
        {/* Left: Trading Rules toggle */}
        <button
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            border: "none",
            background: "transparent",
            fontFamily: "Baloo 2, cursive",
            fontWeight: 700,
            fontSize: ".82rem",
            color: "var(--black-75)",
            padding: "10px 0",
            cursor: "pointer",
          }}
          onClick={() => setOpen((o) => !o)}
        >
          <span>📋 Trading Rules</span>
          <svg
            width="12"
            height="12"
            viewBox="0 0 12 12"
            fill="none"
            stroke="var(--black)"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M6 1.5L0.8 10.5h10.4L6 1.5z" />
            <line x1="6" y1="5" x2="6" y2="7.5" />
            <circle cx="6" cy="9" r=".5" fill="var(--black)" stroke="none" />
          </svg>
          {open ? <IconChevronUp /> : <IconChevronDown />}
        </button>

        {/* Right: Open dispute button */}
        <button
          style={{
            display: "flex",
            alignItems: "center",
            gap: 5,
            border: "1.5px solid rgba(223,50,31,.25)",
            borderRadius: 999,
            background: "white",
            fontFamily: "Baloo 2, cursive",
            fontWeight: 700,
            fontSize: ".72rem",
            color: "var(--error)",
            padding: "5px 12px",
            cursor: disabled || disputeOpen ? "default" : "pointer",
            opacity: disabled ? 0.4 : 1,
          }}
          onClick={() => !disabled && !disputeOpen && onOpenDispute?.()}
          onMouseEnter={(e) => {
            if (!disabled && !disputeOpen)
              e.currentTarget.style.background = "var(--error-bg)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = "white";
          }}
        >
          <IconDispute />{" "}
          <span>{disputeOpen ? "dispute open" : "open dispute"}</span>
        </button>
      </div>
      {open && (
        <div
          style={{
            padding: "0 18px 14px",
            fontSize: ".82rem",
            color: "var(--black-75)",
            lineHeight: 1.7,
          }}
        >
          <p style={{ marginBottom: 10 }}>
            <strong>For the Seller:</strong>
            <br />– do not release the escrow before receiving the money in your
            account, no matter what the buyer says
          </p>
          <p style={{ marginBottom: 10 }}>
            <strong>For the Buyer:</strong>
            <br />
            – confirm "I made the payment" only after having done so
            <br />– only pay the Seller to the details provided in the Contract
            Screen, after the escrow has been funded
          </p>
          <p>
            <strong>For all:</strong>
            <br />
            – the payment details used must match exactly
            <br />
            – communications between the two parties must be conducted in this
            chat only.
            <br />– if counterpart displays suspect behavior, start a dispute by
            pressing the top right icon on this screen
          </p>
        </div>
      )}
    </div>
  );
}

// ─── ESCROW VERIFICATION CARD (Seller) ───────────────────────────────────────
// Shown instead of the funding card while the escrow is being checked, or when
// it failed the check: no address and no QR to fund. The seller can retry (a
// network error also lands here) or cancel the trade.
export function EscrowVerificationCard({ status, error, onRetry, onCancelTrade }) {
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const buttonStyle = {
    width: "100%",
    padding: "10px 14px",
    borderRadius: 999,
    border: "1px solid var(--black-10)",
    background: "var(--surface-2)",
    color: "var(--black-65)",
    fontFamily: "Baloo 2, cursive",
    fontSize: ".82rem",
    fontWeight: 700,
    cursor: "pointer",
  };

  if (status !== "failed") {
    return (
      <div style={{ padding: "20px 0", textAlign: "center", fontSize: ".82rem", color: "var(--black-65)" }}>
        Verifying the escrow address…
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          gap: 8,
          background: "var(--error-bg)",
          border: "1px solid rgba(223,50,31,.2)",
          borderRadius: 8,
          padding: "10px 12px",
          fontSize: ".82rem",
          color: "var(--error)",
          fontWeight: 600,
          lineHeight: 1.5,
        }}
      >
        <IconAlert />
        <span>{error}</span>
      </div>
      <button onClick={onRetry} style={buttonStyle}>
        Try again
      </button>
      {onCancelTrade && (
        <button onClick={() => setShowCancelConfirm(true)} style={buttonStyle}>
          Cancel trade
        </button>
      )}
      {showCancelConfirm && (
        <ConfirmModal
          title="Cancel trade?"
          body="Are you sure? Canceling now, after accepting the trade, will negatively impact your reputation."
          confirmLabel="Yes, cancel"
          cancelLabel="Keep trade"
          onConfirm={() => {
            setShowCancelConfirm(false);
            onCancelTrade();
          }}
          onCancel={() => setShowCancelConfirm(false)}
        />
      )}
    </div>
  );
}

// ─── ESCROW V4 SETUP CARD (Seller) ──────────────────────────────────────────
// Escrow v4: the contract starts without the seller's part of the escrow. Only
// the phone makes it (the escrow key is fully hardened, the MuSig2 nonce never
// leaves the phone), so the web asks the phone to send it, like the other
// mobile actions. The funding card replaces this one once the escrow exists.
// On a trade on a non-VIP Sell Offer (`isMove`), the phone also moves the
// offer's funded escrow into the trade's escrow: there is nothing to fund.
export function EscrowV4SetupCard({ actionId, loading, error, onRequest, onCancelTrade, isMove = false }) {
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ fontSize: ".82rem", color: "var(--black-65)", lineHeight: 1.5 }}>
        {isMove
          ? "Your trade has started. Move your sats into the trade's escrow from your Peach mobile app: your escrow keys are created and kept on your phone, and the sats you funded your offer with are sent there."
          : "Your trade has started. Set up the escrow from your Peach mobile app: your escrow keys are created and kept on your phone. The escrow address to fund appears here once it is done."}
      </div>
      {actionId ? (
        <MobilePendingButton
          label="Request sent — check your phone"
          type="sellerSubmitEscrowV4Info"
          actionId={actionId}
        />
      ) : (
        <button
          onClick={onRequest}
          disabled={loading}
          style={{
            width: "100%",
            padding: "10px 14px",
            borderRadius: 999,
            border: "none",
            background: "var(--grad)",
            color: "white",
            fontFamily: "Baloo 2, cursive",
            fontSize: ".82rem",
            fontWeight: 800,
            cursor: loading ? "default" : "pointer",
            opacity: loading ? 0.6 : 1,
          }}
        >
          {loading
            ? "Sending request…"
            : isMove
              ? "Move sats in mobile app"
              : "Set up escrow in mobile app"}
        </button>
      )}
      {error && (
        <div style={{ color: "var(--error)", fontSize: ".74rem", fontWeight: 600 }}>
          {error}
        </div>
      )}
      {onCancelTrade && (
        <button
          onClick={() => setShowCancelConfirm(true)}
          style={{
            background: "none",
            border: "none",
            color: "var(--black-50)",
            fontSize: ".74rem",
            fontWeight: 600,
            cursor: "pointer",
            textDecoration: "underline",
          }}
        >
          Cancel trade
        </button>
      )}
      {showCancelConfirm && (
        <ConfirmModal
          title="Cancel trade?"
          body="Are you sure? Canceling now, after accepting the trade, will negatively impact your reputation."
          confirmLabel="Yes, cancel"
          cancelLabel="Keep trade"
          onConfirm={() => {
            setShowCancelConfirm(false);
            onCancelTrade();
          }}
          onCancel={() => setShowCancelConfirm(false)}
        />
      )}
    </div>
  );
}

// ─── ESCROW MOVE CARD (Seller) ───────────────────────────────────────────────
// A trade on a non-VIP Sell Offer, once the phone sent the move: the sats go
// from the offer's escrow to the trade's escrow on their own. Never shows an
// address to fund.
export function EscrowMoveCard() {
  return (
    <div style={{ fontSize: ".82rem", color: "var(--black-65)", lineHeight: 1.5 }}>
      Your sats are being moved into the trade's escrow. Nothing to send: this
      updates once the transaction is seen on the network.
    </div>
  );
}

// ─── ESCROW FUNDING CARD (Seller) ────────────────────────────────────────────
export function EscrowFundingCard({
  address,
  sats,
  btcPrice,
  onFundViaMobile,
  // Cancel the contract from the funding stage (seller still allowed to cancel
  // before funding, with a reputation penalty). Opens a confirmation popup.
  onCancelTrade,
  // Pending-action id from server (number when triggered, true as fallback,
  // null/undefined when not yet triggered). On phone with a numeric id, we
  // render an "Open Peach App" deep-link instead of the request-sent text.
  fundActionId,
  fundLoading,
  fundError,
}) {
  const [withAmount, setWithAmount] = useState(true);
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [copiedAmt, setCopiedAmt] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  const btcAmount = (sats / 100_000_000).toFixed(8);
  // BIP21 URI: bitcoin:<address>?amount=<btc> when withAmount, else just address
  const qrContent = withAmount
    ? `bitcoin:${address}?amount=${btcAmount}`
    : address;

  function copy(val, setter) {
    navigator.clipboard?.writeText(val).catch(() => {});
    setter(true);
    setTimeout(() => setter(false), 1500);
  }

  function EscrowQR({ size = 160 }) {
    return (
      <QRCodeSVG
        value={qrContent}
        size={size}
        fgColor="#2B1911"
        bgColor="#ffffff"
        level="M"
      />
    );
  }

  return (
    <div
      className="escrow-funding-card"
      style={{
        background: "var(--surface)",
        border: "1.5px solid var(--black-10)",
        borderRadius: 14,
        overflow: "hidden",
        marginBottom: 16,
        maxWidth: 530,
      }}
    >
      {/* Header */}
      <div
        style={{
          background: "var(--primary-mild)",
          padding: "10px 16px",
          fontSize: ".72rem",
          fontWeight: 700,
          color: "var(--primary-dark)",
          textTransform: "uppercase",
          letterSpacing: ".05em",
          display: "flex",
          alignItems: "center",
          gap: 6,
        }}
      >
        <IconLock /> Fund the Escrow
      </div>

      {/* Amount highlight */}
      <div
        style={{
          padding: "14px 16px 12px",
          borderBottom: "1px solid var(--black-5)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div>
          <div
            style={{
              fontSize: ".68rem",
              fontWeight: 700,
              color: "var(--black-65)",
              textTransform: "uppercase",
              letterSpacing: ".05em",
              marginBottom: 3,
            }}
          >
            Amount to send
          </div>
          <SatsAmount sats={sats} size="lg" />
          <div
            style={{
              fontSize: ".78rem",
              color: "var(--black-65)",
              marginTop: 2,
            }}
          >
            = {btcAmount} BTC
          </div>
        </div>
        <button
          style={{
            display: "flex",
            alignItems: "center",
            gap: 5,
            border: "1px solid var(--black-10)",
            background: copiedAmt ? "var(--success-bg)" : "var(--surface)",
            borderRadius: 999,
            fontFamily: "Baloo 2, cursive",
            fontSize: ".72rem",
            fontWeight: 700,
            color: copiedAmt ? "var(--success)" : "var(--black-65)",
            padding: "5px 12px",
            cursor: "pointer",
            transition: "all .2s",
          }}
          onClick={() => copy(btcAmount, setCopiedAmt)}
        >
          {copiedAmt ? (
            <>
              <IconCheck /> Copied!
            </>
          ) : (
            <>
              <IconCopy /> Copy BTC
            </>
          )}
        </button>
      </div>

      {/* QR code */}
      <div
        style={{
          padding: "16px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 12,
        }}
      >
        {!address ? (
          <div
            style={{
              padding: "32px 16px",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 10,
            }}
          >
            <div
              style={{
                width: 28,
                height: 28,
                border: "3px solid var(--black-10)",
                borderTopColor: "var(--primary)",
                borderRadius: "50%",
                animation: "spin 1s linear infinite",
              }}
            />
            <div
              style={{
                fontSize: ".78rem",
                color: "var(--black-65)",
                fontWeight: 600,
              }}
            >
              Generating escrow address...
            </div>
          </div>
        ) : (
          <>
            <div
              style={{
                padding: 10,
                background: "white",
                border: "1px solid var(--black-10)",
                borderRadius: 10,
                display: "inline-block",
              }}
            >
              <EscrowQR size={160} />
            </div>

            {/* Toggle */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 0,
                background: "var(--black-5)",
                borderRadius: 999,
                padding: 3,
                fontSize: ".72rem",
                fontWeight: 700,
              }}
            >
              <button
                style={{
                  border: "none",
                  borderRadius: 999,
                  padding: "4px 14px",
                  cursor: "pointer",
                  fontFamily: "Baloo 2, cursive",
                  fontSize: ".72rem",
                  fontWeight: 700,
                  background: !withAmount ? "var(--surface)" : "transparent",
                  color: !withAmount ? "var(--black)" : "var(--black-65)",
                  boxShadow: !withAmount ? "0 1px 3px rgba(0,0,0,.1)" : "none",
                  transition: "all .15s",
                }}
                onClick={() => setWithAmount(false)}
              >
                Address only
              </button>
              <button
                style={{
                  border: "none",
                  borderRadius: 999,
                  padding: "4px 14px",
                  cursor: "pointer",
                  fontFamily: "Baloo 2, cursive",
                  fontSize: ".72rem",
                  fontWeight: 700,
                  background: withAmount ? "var(--surface)" : "transparent",
                  color: withAmount ? "var(--black)" : "var(--black-65)",
                  boxShadow: withAmount ? "0 1px 3px rgba(0,0,0,.1)" : "none",
                  transition: "all .15s",
                }}
                onClick={() => setWithAmount(true)}
              >
                Address + amount
              </button>
            </div>

            <div
              style={{
                fontSize: ".68rem",
                color: "var(--black-65)",
                textAlign: "center",
                lineHeight: 1.5,
              }}
            >
              {withAmount
                ? "QR includes amount — most wallets will fill it in automatically"
                : "QR contains address only — enter the amount manually in your wallet"}
            </div>
          </>
        )}
      </div>

      {/* Address */}
      {address && (
        <div
          style={{
            padding: "12px 16px 14px",
            borderTop: "1px solid var(--black-5)",
          }}
        >
          <div
            style={{
              fontSize: ".68rem",
              fontWeight: 700,
              color: "var(--black-65)",
              textTransform: "uppercase",
              letterSpacing: ".05em",
              marginBottom: 6,
            }}
          >
            Escrow address
          </div>
          <div
            style={{
              fontFamily: "monospace",
              fontSize: ".72rem",
              color: "var(--black)",
              wordBreak: "break-all",
              lineHeight: 1.6,
              marginBottom: 8,
            }}
          >
            {address}
          </div>
          <button
            style={{
              display: "flex",
              alignItems: "center",
              gap: 5,
              border: "1px solid var(--black-10)",
              background: copiedAddr ? "var(--success-bg)" : "var(--surface)",
              borderRadius: 999,
              fontFamily: "Baloo 2, cursive",
              fontSize: ".72rem",
              fontWeight: 700,
              color: copiedAddr ? "var(--success)" : "var(--black-65)",
              padding: "4px 12px",
              cursor: "pointer",
              transition: "all .2s",
            }}
            onClick={() => copy(address, setCopiedAddr)}
          >
            {copiedAddr ? (
              <>
                <IconCheck /> Copied!
              </>
            ) : (
              <>
                <IconCopy /> Copy address
              </>
            )}
          </button>
        </div>
      )}

      {/* Fund via mobile wallet — alternative to scanning QR */}
      {address && onFundViaMobile && (
        <div
          style={{
            padding: "12px 16px 14px",
            borderTop: "1px solid var(--black-5)",
          }}
        >
          <div
            style={{
              fontSize: ".68rem",
              fontWeight: 700,
              color: "var(--black-65)",
              textTransform: "uppercase",
              letterSpacing: ".05em",
              marginBottom: 6,
            }}
          >
            Or fund from your Peach mobile app
          </div>
          {fundActionId ? (
            <MobilePendingButton
              label="Request sent — check your phone"
              type="fundEscrowContract"
              actionId={fundActionId}
            />
          ) : (
            <button
              onClick={onFundViaMobile}
              disabled={fundLoading}
              style={{
                width: "100%",
                padding: "10px 14px",
                borderRadius: 999,
                border: "none",
                background: "var(--grad)",
                color: "white",
                fontFamily: "Baloo 2, cursive",
                fontSize: ".82rem",
                fontWeight: 800,
                cursor: fundLoading ? "default" : "pointer",
                opacity: fundLoading ? 0.6 : 1,
              }}
            >
              {fundLoading ? "Sending request…" : "Fund via mobile app"}
            </button>
          )}
          {fundError && (
            <div
              style={{
                color: "var(--error)",
                fontSize: ".74rem",
                fontWeight: 600,
                marginTop: 6,
              }}
            >
              {fundError}
            </div>
          )}
        </div>
      )}

      {/* Discrete cancel — seller may still cancel before funding (reputation
          penalty). Sits just under "Fund via mobile app", styled grey/low-key. */}
      {onCancelTrade && (
        <div
          style={{
            padding: "12px 16px 14px",
            borderTop: "1px solid var(--black-5)",
          }}
        >
          <button
            onClick={() => setShowCancelConfirm(true)}
            style={{
              width: "100%",
              padding: "10px 14px",
              borderRadius: 999,
              border: "1px solid var(--black-10)",
              background: "var(--surface-2)",
              color: "var(--black-65)",
              fontFamily: "Baloo 2, cursive",
              fontSize: ".82rem",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Cancel trade
          </button>
        </div>
      )}

      {showCancelConfirm && (
        <ConfirmModal
          title="Cancel trade?"
          body="Are you sure? Canceling now, after accepting the trade, will negatively impact your reputation."
          confirmLabel="Yes, cancel"
          cancelLabel="Keep trade"
          onConfirm={() => {
            setShowCancelConfirm(false);
            onCancelTrade();
          }}
          onCancel={() => setShowCancelConfirm(false)}
        />
      )}
    </div>
  );
}

// ─── WRONG AMOUNT FUNDED CARD ────────────────────────────────────────────────
// Two branches:
//   A) fundingAmountDifferent — seller's own offer, choice: continue or refund
//   B) wrongAmountFundedOnContract / wrongAmountFundedOnContractRefundWaiting — exact amount required, auto-refund
export function WrongAmountFundedCard({
  status,
  expectedSats,
  actualSats,
  loading,
  onContinueTrade,
  onRefundEscrow,
  onClose,
  // Refund pending-action id (number when triggered, true sentinel otherwise).
  // On phone with a numeric id we render an "Open Peach App" deep-link.
  refundActionId,
  onPendingClick,
  // Error from a failed refund/continue request — shown under the buttons.
  refundError,
}) {
  const isFundingDifferent = status === "fundingAmountDifferent";

  return (
    <div
      style={{
        background: "var(--warning-soft)",
        border: "1px solid color-mix(in srgb, var(--warning) 22%, transparent)",
        borderRadius: 12,
        padding: "20px 18px",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginBottom: 10,
        }}
      >
        <div
          style={{
            width: 36,
            height: 36,
            borderRadius: "50%",
            background: "color-mix(in srgb, var(--warning) 14%, transparent)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <span style={{ fontSize: "1.1rem" }}>⚠</span>
        </div>
        <div
          style={{ fontWeight: 800, fontSize: "1rem", color: "var(--warning)" }}
        >
          {isFundingDifferent ? "Wrong Amount Funded" : "Incorrect Funding"}
        </div>
      </div>

      {/* Body text */}
      <div
        style={{
          fontSize: ".85rem",
          color: "var(--black-65)",
          lineHeight: 1.6,
          marginBottom: 16,
        }}
      >
        {isFundingDifferent
          ? "You funded the escrow with a different amount than the trade was made for. Decide whether to continue the trade with the funded amount, or refund the escrow to yourself."
          : "You funded the escrow with an amount that can't be used for this trade. The escrow will be refunded to you."}
      </div>

      {/* Amount comparison — only for fundingAmountDifferent */}
      {isFundingDifferent && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 8,
            background: "color-mix(in srgb, var(--warning) 8%, transparent)",
            borderRadius: 8,
            padding: "12px 14px",
            marginBottom: 16,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <span
              style={{
                fontSize: ".78rem",
                fontWeight: 600,
                color: "var(--warning)",
                minWidth: 70,
              }}
            >
              Made for
            </span>
            <SatsAmount sats={expectedSats} size="sm" />
          </div>
          <div
            style={{
              height: 1,
              background: "color-mix(in srgb, var(--warning) 14%, transparent)",
            }}
          />
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <span
              style={{
                fontSize: ".78rem",
                fontWeight: 600,
                color: "var(--warning)",
                minWidth: 70,
              }}
            >
              Funded
            </span>
            {loading ? (
              <span
                style={{
                  fontSize: ".82rem",
                  color: "var(--warning)",
                  fontWeight: 600,
                }}
              >
                Loading…
              </span>
            ) : actualSats != null ? (
              <SatsAmount sats={actualSats} size="sm" />
            ) : (
              <span
                style={{
                  fontSize: ".82rem",
                  color: "var(--warning)",
                  fontWeight: 600,
                }}
              >
                —
              </span>
            )}
          </div>
        </div>
      )}

      {/* Buttons — for wrongAmountFundedOnContractRefundWaiting the seller
        still needs to press Refund Escrow to trigger the mobile action, so
        we don't short-circuit that status here. */}
      {refundActionId ? (
        <MobilePendingButton
          label="Refund pending on mobile app…"
          type="refundEscrowContract"
          actionId={refundActionId}
          onClick={onPendingClick}
        />
      ) : (
        <div style={{ display: "flex", gap: 10 }}>
          {isFundingDifferent ? (
            <>
              <button
                onClick={onRefundEscrow}
                style={{
                  flex: 1,
                  border: "1.5px solid var(--black-10)",
                  background: "var(--surface)",
                  borderRadius: 999,
                  fontFamily: "Baloo 2, cursive",
                  fontWeight: 700,
                  fontSize: ".85rem",
                  color: "var(--black)",
                  padding: "11px",
                  cursor: "pointer",
                }}
                onMouseEnter={(e) =>
                  (e.currentTarget.style.borderColor = "var(--primary)")
                }
                onMouseLeave={(e) =>
                  (e.currentTarget.style.borderColor = "var(--black-10)")
                }
              >
                Refund Escrow
              </button>
              <button
                onClick={onContinueTrade}
                disabled={loading}
                style={{
                  flex: 1,
                  border: "none",
                  background: loading ? "var(--black-25)" : "var(--grad)",
                  borderRadius: 999,
                  fontFamily: "Baloo 2, cursive",
                  fontWeight: 800,
                  fontSize: ".85rem",
                  color: "white",
                  padding: "11px",
                  cursor: loading ? "not-allowed" : "pointer",
                  boxShadow: loading
                    ? "none"
                    : "0 2px 10px rgba(245,101,34,.3)",
                  transition: "filter .15s",
                }}
                onMouseEnter={(e) => {
                  if (!loading)
                    e.currentTarget.style.filter = "brightness(0.95)";
                }}
                onMouseLeave={(e) => (e.currentTarget.style.filter = "")}
              >
                Continue Trade
              </button>
            </>
          ) : (
            <button
              onClick={onRefundEscrow}
              style={{
                flex: 1,
                border: "1.5px solid var(--black-10)",
                background: "var(--surface)",
                borderRadius: 999,
                fontFamily: "Baloo 2, cursive",
                fontWeight: 700,
                fontSize: ".85rem",
                color: "var(--black)",
                padding: "11px",
                cursor: "pointer",
              }}
              onMouseEnter={(e) =>
                (e.currentTarget.style.borderColor = "var(--primary)")
              }
              onMouseLeave={(e) =>
                (e.currentTarget.style.borderColor = "var(--black-10)")
              }
            >
              Refund Escrow
            </button>
          )}
        </div>
      )}

      {/* Error from a failed refund/continue request — rendered under the
          buttons, next to the action that triggered it. */}
      {refundError && (
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: 8,
            background: "var(--error-bg)",
            border: "1px solid rgba(223,50,31,.2)",
            borderRadius: 8,
            padding: "10px 12px",
            marginTop: 12,
            fontSize: ".82rem",
            color: "var(--error)",
            fontWeight: 600,
            lineHeight: 1.5,
          }}
        >
          <span>{refundError}</span>
        </div>
      )}
    </div>
  );
}

// ─── SLIDE TO CONFIRM ────────────────────────────────────────────────────────
export function SlideToConfirm({
  label,
  onConfirm,
  disabled = false,
  confirmedColor = "var(--success)",
  requiresMobileConfirm = false,
}) {
  const [dragging, setDragging] = useState(false);
  const [pos, setPos] = useState(0);
  const [confirmed, setConfirmed] = useState(false);
  // For mobile-signing actions: slider freezes at the right edge in default
  // colors (no green, no "Done") while we wait for the parent to swap us out
  // for a "Confirm in mobile app" pending button. Avoids a misleading flash
  // of completion before the action is actually confirmed on the phone.
  const [awaitingMobile, setAwaitingMobile] = useState(false);
  const trackRef = useRef(null);
  const startXRef = useRef(0);
  const THUMB = 48;

  function getMax() {
    return (trackRef.current?.offsetWidth ?? 280) - THUMB - 4;
  }

  function onPointerDown(e) {
    if (disabled || confirmed || awaitingMobile) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    startXRef.current = e.clientX - pos;
  }

  function onPointerMove(e) {
    if (!dragging) return;
    const next = Math.max(0, Math.min(e.clientX - startXRef.current, getMax()));
    setPos(next);
  }

  function onPointerUp() {
    if (!dragging) return;
    setDragging(false);
    if (pos >= getMax() * 0.88) {
      setPos(getMax());
      if (requiresMobileConfirm) {
        setAwaitingMobile(true);
      } else {
        setConfirmed(true);
      }
      onConfirm && onConfirm();
    } else {
      setPos(0);
    }
  }

  const progress =
    confirmed || awaitingMobile ? 1 : pos / Math.max(getMax(), 1);

  return (
    <div
      ref={trackRef}
      style={{
        position: "relative",
        height: 52,
        borderRadius: 999,
        background: confirmed
          ? confirmedColor
          : `linear-gradient(90deg, rgba(245,101,34,${0.12 + progress * 0.18}) ${progress * 100}%, var(--black-5) ${progress * 100}%)`,
        border: `1.5px solid ${confirmed ? confirmedColor : "var(--black-10)"}`,
        overflow: "hidden",
        userSelect: "none",
        touchAction: "none",
        cursor: disabled ? "not-allowed" : confirmed ? "default" : "grab",
        transition: dragging ? "none" : "background .3s, border-color .3s",
        opacity: disabled ? 0.5 : 1,
      }}
    >
      {/* Track label */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: ".82rem",
          fontWeight: 700,
          color: confirmed ? "white" : "var(--black-75)",
          pointerEvents: "none",
          opacity: confirmed ? 1 : Math.max(0, 1 - progress * 2.5),
          transition: "opacity .2s",
        }}
      >
        {confirmed ? "✓  Done" : label}
      </div>

      {/* Thumb */}
      {!confirmed && !awaitingMobile && (
        <div
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          style={{
            position: "absolute",
            top: 2,
            left: 2 + pos,
            width: THUMB,
            height: THUMB - 4,
            borderRadius: 999,
            background: "var(--grad)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 2px 8px rgba(245,101,34,.4)",
            cursor: disabled ? "not-allowed" : "grab",
            transition: dragging ? "none" : "left .25s cubic-bezier(.4,0,.2,1)",
            color: "white",
          }}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 18 18"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          >
            <polyline points="6,5 12,9 6,13" />
          </svg>
        </div>
      )}
    </div>
  );
}

// ─── DISPUTE BANNER ──────────────────────────────────────────────────────────
const OUTCOME_LABELS = {
  buyerWins: "The dispute has been resolved in favour of the buyer.",
  sellerWins: "The dispute has been resolved in favour of the seller.",
  none: "The dispute has been reviewed and dismissed — no action taken.",
  cancelTrade: "The trade has been cancelled and the seller will be refunded.",
  payOutBuyer:
    "The dispute has been resolved — the buyer will receive the payout.",
};

export function DisputeBanner({ scenario, onAction }) {
  const {
    role,
    disputeActive,
    disputeInitiator,
    disputeOutcome,
    disputeWinner,
    disputeOutcomeAcknowledgedBy,
    isEmailRequired,
    disputeAcknowledgedByCounterParty,
  } = scenario;
  const peachId = window.__PEACH_AUTH__?.peachId;
  const iInitiated = disputeInitiator === peachId;
  const myRole = role === "buyer" ? "buyer" : "seller";
  const alreadyAckedOutcome = (disputeOutcomeAcknowledgedBy ?? []).includes(
    myRole,
  );

  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [acked, setAcked] = useState(false);

  const boxStyle = {
    background: "var(--error-bg)",
    border: "1px solid rgba(223,50,31,.2)",
    borderRadius: 10,
    padding: "12px 14px",
    fontSize: ".82rem",
    color: "var(--black)",
    lineHeight: 1.6,
  };

  // ── Dispute resolved: show outcome + acknowledge button ──
  if (
    (disputeOutcome && disputeOutcome !== "none") ||
    (disputeOutcome === "none" && disputeActive === false)
  ) {
    if (alreadyAckedOutcome || acked) {
      return (
        <div style={boxStyle}>
          <strong style={{ color: "var(--black-65)" }}>
            Dispute resolved.
          </strong>
          <br />
          {OUTCOME_LABELS[disputeOutcome] ?? "The dispute has been resolved."}
        </div>
      );
    }
    return (
      <div style={boxStyle}>
        <strong style={{ color: "var(--error)" }}>Dispute resolved</strong>
        <br />
        {OUTCOME_LABELS[disputeOutcome] ?? "The dispute has been resolved."}
      </div>
    );
  }

  // ── Dispute active, counterparty initiated, email required ──
  if (!iInitiated && isEmailRequired && !disputeAcknowledgedByCounterParty) {
    return (
      <div style={boxStyle}>
        <strong style={{ color: "var(--error)" }}>
          Your counterparty has opened a dispute.
        </strong>
        <br />
        Please enter your email address so the Peach mediator can contact you.
        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
          <input
            type="email"
            placeholder="your@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            style={{
              flex: 1,
              padding: "7px 10px",
              borderRadius: 8,
              border: "1px solid var(--black-10)",
              fontSize: ".82rem",
              fontFamily: "inherit",
            }}
          />
          <button
            disabled={submitting || !email.trim()}
            onClick={async () => {
              setSubmitting(true);
              setError(null);
              const ok = await onAction?.("dispute_ack_email", email.trim());
              if (ok) setAcked(true);
              else setError("Failed to submit. Please try again.");
              setSubmitting(false);
            }}
            style={{
              background: "var(--primary)",
              color: "var(--surface)",
              border: "none",
              borderRadius: 8,
              padding: "7px 16px",
              fontWeight: 700,
              fontSize: ".82rem",
              cursor: "pointer",
              opacity: !email.trim() || submitting ? 0.5 : 1,
            }}
          >
            {submitting ? "…" : "SUBMIT"}
          </button>
        </div>
        {error && (
          <div
            style={{ color: "var(--error)", fontSize: ".78rem", marginTop: 6 }}
          >
            {error}
          </div>
        )}
        {acked && (
          <div
            style={{
              color: "var(--success)",
              fontSize: ".78rem",
              marginTop: 6,
            }}
          >
            Email submitted. A mediator will be in touch.
          </div>
        )}
      </div>
    );
  }

  // ── Dispute active, default state (we initiated, or no email needed, or already acked) ──
  return (
    <div style={boxStyle}>
      <strong style={{ color: "var(--error)" }}>Dispute open.</strong> A Peach
      mediator has been assigned to your case and will be in touch soon.
      {iInitiated
        ? " You can provide additional evidence via the chat."
        : " Provide your side of the story via the chat."}
    </div>
  );
}

// ─── SELLER COUNTDOWN ─────────────────────────────────────────────────────────
function SellerPaymentCountdown({ deadline, onExtend }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const ms = deadline ? deadline - now : null;
  const expired = ms !== null && ms <= 0;
  const urgent = ms !== null && ms > 0 && ms < 5 * 60_000; // < 5 min

  // Hide the countdown text once the deadline has passed — the Extend button
  // below conveys the expired state; a negative/"Expired" string is noise.
  let timeStr = null;
  if (ms !== null && ms > 0) {
    const totalSec = Math.floor(ms / 1000);
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    timeStr = h > 0 ? `${h}h ${m}m remaining.` : `${m}m ${s}s remaining.`;
  }

  return (
    <>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          background: "var(--primary-mild)",
          border: "1px solid rgba(196,81,4,.15)",
          borderRadius: 8,
          padding: "10px 12px",
          fontSize: ".83rem",
          color: "var(--primary-dark)",
          fontWeight: 600,
          lineHeight: 1.5,
        }}
      >
        <IconClock />
        <span>
          Waiting for the buyer to send payment.
          {timeStr && (
            <span
              style={{
                color:
                  expired || urgent ? "var(--error)" : "var(--primary-dark)",
              }}
            >
              {" "}
              {timeStr}
            </span>
          )}
        </span>
      </div>
      {expired && (
        <button
          className="action-btn"
          style={{ background: "#D7F2FE", color: "#037DB5" }}
          onClick={onExtend}
          onMouseEnter={(e) => {
            e.currentTarget.style.filter = "brightness(0.92)";
            e.currentTarget.style.transform = "translateY(-1px)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.filter = "";
            e.currentTarget.style.transform = "";
          }}
        >
          ⏱ Extend Deadline (+12h)
        </button>
      )}
    </>
  );
}

// ─── FUNDING DEADLINE PILL (waitingForFunding status) ────────────────────────
export function FundingDeadlinePill({ deadline, role }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (!deadline) return null;
  const ms = deadline - now;
  if (ms <= 0) return null;

  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const timeStr = h > 0 ? `${h}h ${m}m` : `${m}m ${s}s`;

  const isBuyer = role === "buyer";
  const label = isBuyer ? "Seller must fund the escrow in" : "Funding deadline";
  const valueStr = isBuyer ? timeStr : `${timeStr} remaining`;

  return (
    <div
      className="funding-deadline-pill"
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        background: "var(--primary-mild)",
        border: "1.5px solid rgba(196,81,4,.2)",
        borderRadius: 12,
        padding: "12px 16px",
        marginBottom: 20,
        maxWidth: 400,
      }}
    >
      <span style={{ fontSize: "1.5rem", flexShrink: 0 }}>⏳</span>
      <div>
        <div
          style={{
            fontSize: ".72rem",
            fontWeight: 700,
            color: "var(--primary-dark)",
            textTransform: "uppercase",
            letterSpacing: ".05em",
            marginBottom: 1,
          }}
        >
          {label}
        </div>
        <div
          style={{
            fontSize: "1.05rem",
            fontWeight: 800,
            color: "var(--primary-dark)",
          }}
        >
          {valueStr}
        </div>
      </div>
    </div>
  );
}

// Orange-mild card with a green check, bold title, and subtext.
// Used for "completed step" hints in the seller and buyer flows.
export function SuccessBanner({ title, subtitle }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        background: "var(--success-bg)",
        border: "1px solid rgba(5,168,90,.2)",
        borderRadius: 12,
        padding: "12px 16px",
        marginBottom: 12,
      }}
    >
      <span
        aria-hidden="true"
        style={{
          flexShrink: 0,
          width: 28,
          height: 28,
          borderRadius: "50%",
          background: "var(--success)",
          color: "#fff",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: "1rem",
          fontWeight: 800,
          lineHeight: 1,
        }}
      >
        ✓
      </span>
      <div>
        <div
          style={{
            fontSize: "1rem",
            fontWeight: 800,
            color: "var(--success)",
            marginBottom: 2,
          }}
        >
          {title}
        </div>
        <div
          style={{
            fontSize: ".8rem",
            fontWeight: 500,
            color: "var(--black-65)",
            lineHeight: 1.5,
          }}
        >
          {subtitle}
        </div>
      </div>
    </div>
  );
}

// Same shape as SuccessBanner but with an orange "!" — used when the user
// still has an action to take, not when a step is already complete.
export function ActionBanner({ title, subtitle }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        background: "var(--primary-mild)",
        border: "1.5px solid rgba(196,81,4,.2)",
        borderRadius: 12,
        padding: "12px 16px",
        marginBottom: 12,
      }}
    >
      <span
        aria-hidden="true"
        style={{
          flexShrink: 0,
          width: 28,
          height: 28,
          borderRadius: "50%",
          background: "var(--primary)",
          color: "#fff",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: "1rem",
          fontWeight: 800,
          lineHeight: 1,
        }}
      >
        !
      </span>
      <div>
        <div
          style={{
            fontSize: "1rem",
            fontWeight: 800,
            color: "var(--primary-dark)",
            marginBottom: 2,
          }}
        >
          {title}
        </div>
        <div
          style={{
            fontSize: ".8rem",
            fontWeight: 500,
            color: "var(--black-65)",
            lineHeight: 1.5,
          }}
        >
          {subtitle}
        </div>
      </div>
    </div>
  );
}

// ─── ACTION BUTTONS ───────────────────────────────────────────────────────────
export function ActionPanel({
  scenario,
  onAction,
  pendingTask = null,
  onPendingClick = null,
  paymentSliderKey = 0,
  refundSliderKey = 0,
  claimSliderKey = 0,
}) {
  const { tradeStatus: status, role } = scenario;
  const [showConfirm, setShowConfirm] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  // Bumped when the seller cancels the release-bitcoin modal, so the
  // "I've received the payment" slider remounts and returns to its
  // initial (un-slid) state.
  const [confirmSliderKey, setConfirmSliderKey] = useState(0);

  const Btn = ({ label, bg, color, onClick }) => (
    <button
      className="action-btn"
      style={{ background: bg, color: color }}
      onClick={onClick}
      onMouseEnter={(e) => {
        e.currentTarget.style.filter = "brightness(0.92)";
        e.currentTarget.style.transform = "translateY(-1px)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.filter = "";
        e.currentTarget.style.transform = "";
      }}
    >
      {label}
    </button>
  );

  // PendingBtn renders the standardised "check your phone" pending state: an
  // "Open Peach App" deep-link on phone when we have a numeric pending-action id,
  // otherwise the dashed-orange pulsing indicator (clicking it re-opens the
  // signing modal via onPendingClick).
  const PendingBtn = ({ label, type, actionId }) => (
    <MobilePendingButton
      label={label}
      type={type}
      actionId={actionId}
      onClick={onPendingClick}
    />
  );

  const BtnGrad = ({ label, onClick }) => (
    <button className="action-btn-grad" onClick={onClick}>
      {label}
    </button>
  );

  return (
    <>
      {showConfirm && (
        <ConfirmModal
          title="Did you really receive the Fiat?"
          body={
            <>
              <p style={{ margin: "0 0 12px" }}>
                Only confirm if you have actually received the fiat payment in
                your account. You'll be able to rate the buyer once the bitcoin
                has been released.
              </p>
              {scenario.contract?.method?.toLowerCase() === "revolut" && (
                <p style={{ margin: 0 }}>
                  <strong style={{ color: "var(--error)" }}>
                    Revolut users:
                  </strong>{" "}
                  make sure the buyer has paid through Revtag or IBAN, and NOT
                  through debit/credit card or Apple pay. They payments are
                  reversible.
                </p>
              )}
            </>
          }
          confirmLabel="Yes, proceed"
          onCancel={() => {
            setShowConfirm(false);
            setConfirmSliderKey((k) => k + 1);
          }}
          onConfirm={() => {
            setShowConfirm(false);
            onAction("release_bitcoin");
          }}
        />
      )}

      {showCancelConfirm && (
        <ConfirmModal
          title="cancel trade"
          body="Are you sure? The seller has already accepted your trade request, so canceling now will impact your reputation in a major way."
          confirmLabel="Cancel trade"
          cancelLabel="Don't cancel"
          onConfirm={() => {
            setShowCancelConfirm(false);
            onAction("cancel_trade");
          }}
          onCancel={() => setShowCancelConfirm(false)}
        />
      )}

      {(() => {
        const actionEntries = (
          <>
            {/* Buyer waiting for seller to fund escrow */}
            {(status === "fundEscrow" ||
              status === "createEscrow" ||
              status === "waitingForFunding") &&
              role === "buyer" && (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 12,
                    padding: "20px 0",
                    textAlign: "center",
                  }}
                >
                  <div
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: "50%",
                      background: "var(--warning-soft)",
                      border: "2px solid var(--warning)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "1.4rem",
                    }}
                  >
                    ⏳
                  </div>
                  <div style={{ fontWeight: 700, fontSize: ".95rem" }}>
                    Waiting for escrow
                  </div>
                  <div
                    style={{
                      fontSize: ".83rem",
                      color: "var(--black-65)",
                      lineHeight: 1.6,
                      maxWidth: 280,
                    }}
                  >
                    The seller is funding the escrow. Once the Bitcoin is locked
                    in, the trade will begin and you'll be able to send payment.
                  </div>
                  <div
                    style={{
                      fontSize: ".85rem",
                      fontWeight: 700,
                      color: "var(--black-65)",
                    }}
                  >
                    No actions required for the moment.
                  </div>
                </div>
              )}

            {/* Buyer: send payment */}
            {status === "paymentRequired" && role === "buyer" && (
              <>
                {pendingTask === "confirmPayment" ? (
                  <PendingBtn
                    label="Confirm payment in mobile app"
                    type="paymentMade"
                    actionId={
                      scenario.contract?.mobileActionPaymentMadeIsEffective
                    }
                  />
                ) : (
                  <SlideToConfirm
                    key={paymentSliderKey}
                    label="I've sent the payment"
                    onConfirm={() => onAction("payment_sent")}
                    requiresMobileConfirm
                  />
                )}
              </>
            )}

            {/* Seller: waiting for buyer to send payment */}
            {status === "paymentRequired" && role === "seller" && (
              <>
                <SellerPaymentCountdown
                  deadline={scenario.contract.paymentExpectedBy}
                  onExtend={() => onAction("extend_time")}
                />
                {/* Greyed-out — seller cannot confirm payment yet */}
                <SlideToConfirm
                  label="I've received the payment"
                  disabled={true}
                />
              </>
            )}

            {/* Seller: confirm receipt → releases bitcoin */}
            {(status === "confirmPaymentRequired" ||
              status === "releaseEscrow") &&
              role === "seller" && (
                <>
                  {pendingTask === "release" ? (
                    <PendingBtn
                      label="Confirm release in mobile app"
                      type="paymentConfirmed"
                      actionId={
                        scenario.contract
                          ?.mobileActionPaymentConfirmedWasTriggered
                      }
                    />
                  ) : (
                    <SlideToConfirm
                      key={confirmSliderKey}
                      label="I've received the payment"
                      onConfirm={() => setShowConfirm(true)}
                      requiresMobileConfirm
                    />
                  )}
                  <Btn
                    label="Open Dispute"
                    bg="var(--error-bg)"
                    color="var(--error)"
                    onClick={() => onAction("dispute")}
                  />
                </>
              )}

            {/* Buyer: waiting for seller to confirm payment — status card now
            rendered above the counterparty card in index.jsx. Dispute button
            stays here in the actions panel. */}
            {status === "confirmPaymentRequired" && role === "buyer" && (
              <Btn
                label="Open Dispute"
                bg="var(--error-bg)"
                color="var(--error)"
                onClick={() => onAction("dispute")}
              />
            )}

            {/* Payout pending — buyer: banner now rendered above the counterparty
            card in index.jsx so it sits in the trade-details column, not the
            actions column. */}

            {/* Payout pending — seller: trade done, release broadcasting */}
            {status === "payoutPending" && role === "seller" && (
              <SuccessBanner
                title="You're done! Bitcoin released to the buyer."
                subtitle="The transaction is broadcasting. This may take a few minutes to confirm."
              />
            )}

            {/* Payment too late — seller POV. After "Cancel Trade", the contract
            transitions to refundOrReviveRequired (deriveDisplayStatus normalizes
            tradeCanceled too), so the post-cancel UI is rendered by the
            refundOrReviveRequired branch below. */}
            {/* Payment too late — seller POV: status card now rendered above the
            counterparty card in index.jsx (status, not action). */}
            {status === "paymentTooLate" && role === "seller" && (
              <>
                <SlideToConfirm
                  label="Cancel Trade"
                  onConfirm={() => onAction("cancel_trade")}
                  confirmedColor="var(--error)"
                />
                <SlideToConfirm
                  label="Give More Time"
                  onConfirm={() => onAction("extend_time")}
                />
              </>
            )}

            {/* refundOrReviveRequired — seller POV: status card now rendered above
            the counterparty card in index.jsx (status, not action). */}
            {status === "refundOrReviveRequired" &&
              role === "seller" &&
              !scenario.revived &&
              !scenario.refunded && (
                <>
                  <SlideToConfirm
                    label="Re-publish Offer"
                    onConfirm={() => onAction("republish_offer")}
                    disabled={pendingTask === "refund"}
                  />
                  {pendingTask === "refund" ? (
                    <PendingBtn
                      label="Confirm refund in mobile app"
                      type="refundEscrowContract"
                      actionId={
                        scenario.contract?.mobileActionRefundWasTriggered
                      }
                    />
                  ) : (
                    <SlideToConfirm
                      key={refundSliderKey}
                      label="Refund Escrow"
                      onConfirm={() => onAction("refund_escrow")}
                      requiresMobileConfirm
                    />
                  )}
                </>
              )}

            {/* refundOrReviveRequired — revived / refunded info cards now rendered
            above the counterparty card in index.jsx (status, not action). */}

            {/* refundTxSignatureRequired — seller must sign the refund tx from
            mobile. Status card now rendered above the counterparty card in
            index.jsx (status, not action). */}
            {status === "refundTxSignatureRequired" && role === "seller" && (
              <>
                {pendingTask === "refund" ? (
                  // a trade on a non-VIP Sell Offer canceled before the move:
                  // the phone refunds that offer's escrow (offer-level action)
                  scenario.contract?.escrowV4?.originSellOfferId != null &&
                  !scenario.contract?.escrowV4?.moveTxId ? (
                    <PendingBtn
                      label="Confirm refund in mobile app"
                      type="refundEscrow"
                      actionId={scenario.contract?.originMobileActionRefundWasTriggered ?? true}
                    />
                  ) : (
                    <PendingBtn
                      label="Confirm refund in mobile app"
                      type="refundEscrowContract"
                      actionId={scenario.contract?.mobileActionRefundWasTriggered}
                    />
                  )
                ) : (
                  <SlideToConfirm
                    key={refundSliderKey}
                    label="Sign Refund with mobile app"
                    onConfirm={() => onAction("refund_escrow")}
                    requiresMobileConfirm
                  />
                )}
              </>
            )}

            {/* claimEscrowRequired — escrow v4, the buyer won the dispute and
            takes the coins through the buyer leaf, signed on the phone */}
            {status === "claimEscrowRequired" && role === "buyer" && (
              <>
                {pendingTask === "claimEscrow" ? (
                  <PendingBtn
                    label="Confirm in mobile app"
                    type="claimEscrow"
                    actionId={scenario.contract?.mobileActionClaimEscrowWasTriggered}
                  />
                ) : (
                  <SlideToConfirm
                    key={claimSliderKey}
                    label="Receive the bitcoin"
                    onConfirm={() => onAction("claim_escrow")}
                    requiresMobileConfirm
                  />
                )}
              </>
            )}

            {/* Payment too late — buyer POV: status card now rendered above the
            counterparty card in index.jsx (status, not action). */}

            {/* Trade cancelled — final state. Status card now rendered above the
            counterparty card in index.jsx (status, not action). */}
            {(status === "tradeCanceled" || status === "confirmCancelation") &&
              scenario.revived &&
              role === "seller" &&
              scenario.newOfferId && (
                <Btn
                  label="Go to new trade"
                  bg="var(--primary-bg)"
                  color="var(--primary)"
                  onClick={() =>
                    onAction("go_to_new_offer", scenario.newOfferId)
                  }
                />
              )}

            {/* Dispute states — DisputeBanner now rendered above the counterparty
            card in index.jsx (status, not action). */}

            {/* Cancel trade — available during active trade phases for buyer only (seller cancels at offer level or via dispute) */}
            {[
              "paymentRequired",
              "fundEscrow",
              "createEscrow",
              "waitingForFunding",
              "escrowWaitingForConfirmation",
            ].includes(status) &&
              role === "buyer" &&
              !scenario.disputeActive && (
                <Btn
                  label="Cancel Trade"
                  bg="var(--error-bg)"
                  color="var(--error)"
                  onClick={() => setShowCancelConfirm(true)}
                />
              )}
          </>
        );
        const renderedActions = Children.toArray(
          actionEntries.props.children,
        ).filter(Boolean);
        const isExempt =
          status === "rateUser" ||
          status === "tradeCompleted" ||
          (role === "seller" &&
            [
              "fundEscrow",
              "createEscrow",
              "waitingForFunding",
              "fundingAmountDifferent",
              "wrongAmountFundedOnContract",
              "wrongAmountFundedOnContractRefundWaiting",
            ].includes(status));
        const showEmptyPlaceholder = !isExempt && renderedActions.length === 0;
        return (
          <div className="action-panel">
            {showEmptyPlaceholder && (
              <div
                style={{
                  fontSize: ".85rem",
                  fontWeight: 700,
                  color: "var(--black-65)",
                  padding: "4px 0",
                }}
              >
                No actions required for the moment.
              </div>
            )}
            {actionEntries}
          </div>
        );
      })()}
    </>
  );
}

// ─── RATING PANEL ────────────────────────────────────────────────────────────
export function RatingPanel({ counterparty, onRate }) {
  const [rating, setRating] = useState(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  if (submitted) {
    return (
      <div
        style={{
          textAlign: "center",
          padding: "20px 0",
          fontSize: ".9rem",
          color: "var(--success)",
          fontWeight: 700,
        }}
      >
        <div style={{ fontSize: "1.5rem", marginBottom: 8 }}>✓</div>
        Rating submitted. Thanks!
      </div>
    );
  }

  const disabled = !rating || submitting;

  return (
    <div
      style={{
        background: "linear-gradient(135deg,var(--bg),var(--primary-mild))",
        border: "1.5px solid rgba(245,101,34,.2)",
        borderRadius: 14,
        padding: "20px",
        marginTop: 8,
      }}
    >
      <div style={{ fontWeight: 800, fontSize: "1rem", marginBottom: 4 }}>
        Trade Complete! 🎉
      </div>
      <div
        style={{
          fontSize: ".85rem",
          color: "var(--black-65)",
          marginBottom: 16,
        }}
      >
        How was trading with <strong>{counterparty.name}</strong>?
      </div>
      <div style={{ display: "flex", gap: 12, marginBottom: 16 }}>
        <button
          className={`rating-btn${rating === 5 ? " rating-selected-good" : ""}`}
          onClick={() => setRating(5)}
          disabled={submitting}
        >
          <IconThumbUp />
          <span>Positive</span>
        </button>
        <button
          className={`rating-btn${rating === 1 ? " rating-selected-bad" : ""}`}
          onClick={() => setRating(1)}
          disabled={submitting}
        >
          <IconThumbDown />
          <span>Negative</span>
        </button>
      </div>
      <button
        className="action-btn-grad"
        disabled={disabled}
        style={{
          opacity: disabled ? 0.5 : 1,
          cursor: disabled ? "not-allowed" : "pointer",
        }}
        onClick={async () => {
          if (disabled) return;
          setSubmitting(true);
          setError(null);
          try {
            await onRate(rating);
            setSubmitted(true);
          } catch (e) {
            setError(e.message || "Failed to submit rating");
          } finally {
            setSubmitting(false);
          }
        }}
      >
        {submitting ? "Submitting…" : "Submit Rating"}
      </button>
      {error && (
        <div
          style={{
            marginTop: 12,
            fontSize: ".8rem",
            color: "var(--error)",
            textAlign: "center",
          }}
        >
          {error}
        </div>
      )}
    </div>
  );
}

// ─── TRADE COMPLETE MODAL ─────────────────────────────────────────────────────
export function TradeCompleteModal({
  role,
  counterpartyName,
  onRate,
  onClose,
}) {
  const [rating, setRating] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!submitted) return;
    const t = setTimeout(onClose, 1500);
    return () => clearTimeout(t);
  }, [submitted, onClose]);

  const submit = async () => {
    if (!rating || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      await onRate(rating);
      setSubmitted(true);
    } catch (e) {
      setError(e?.message || "Could not submit rating");
      setSubmitting(false);
    }
  };

  return (
    <div className="tc-modal-backdrop" onClick={onClose}>
      <div className="tc-modal-card" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="tc-close"
          onClick={onClose}
          aria-label="Close"
        >
          ✕
        </button>

        {!submitted ? (
          <>
            <div className="tc-icon" aria-hidden="true">
              ✓
            </div>
            <div className="tc-headline">Trade Complete!</div>
            <div className="tc-sub">
              {role === "buyer"
                ? "Your sats are on their way"
                : "You've successfully sold Bitcoin"}
            </div>

            <div className="tc-divider" />

            <div className="tc-rating-prompt">
              How was trading with <strong>{counterpartyName}</strong>?
            </div>
            <div className="tc-rating-row">
              <button
                type="button"
                className={`rating-btn${rating === 5 ? " rating-selected-good" : ""}`}
                onClick={() => setRating(5)}
                disabled={submitting}
              >
                <IconThumbUp />
                <span>Positive</span>
              </button>
              <button
                type="button"
                className={`rating-btn${rating === 1 ? " rating-selected-bad" : ""}`}
                onClick={() => setRating(1)}
                disabled={submitting}
              >
                <IconThumbDown />
                <span>Negative</span>
              </button>
            </div>

            <button
              type="button"
              className="action-btn-grad tc-submit"
              onClick={submit}
              disabled={!rating || submitting}
            >
              {submitting ? "Submitting…" : "Submit Rating"}
            </button>
            {error && <div className="tc-err">{error}</div>}
          </>
        ) : (
          <div className="tc-thanks">
            <div className="tc-checkmark" aria-hidden="true">
              ✓
            </div>
            <div>Thanks!</div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── TRADE BREAKDOWN POPUP ────────────────────────────────────────────────────
// Shown to the buyer after escrow release. Styled with the .bi-modal-card /
// .bi-row* / .tc-close classes from the trade-execution CSS. Parses the broadcast release transaction client-side
// to derive Peach fee, network fee, and the actual amount received; falls
// back to fetching the raw tx hex via Esplora when the contract response
// doesn't carry `releaseTransaction` yet.
export function TradeBreakdownPopup({
  inputAmount,
  releaseTransaction,
  releaseAddress,
  releaseTxId,
  isRegtest,
  esploraBaseUrl,
  onClose,
}) {
  useEffect(() => {
    function onKey(e) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const [fetchedHex, setFetchedHex] = useState(null);
  const [fetchState, setFetchState] = useState(
    releaseTransaction ? "ok" : "idle",
  );

  useEffect(() => {
    if (releaseTransaction || !releaseTxId || !esploraBaseUrl) return;
    let cancelled = false;
    setFetchState("loading");
    getTransactionHex(esploraBaseUrl, releaseTxId)
      .then((hex) => {
        if (cancelled) return;
        setFetchedHex(hex);
        setFetchState("ok");
      })
      .catch(() => {
        if (!cancelled) setFetchState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [releaseTransaction, releaseTxId, esploraBaseUrl]);

  const txHex = releaseTransaction || fetchedHex;
  const breakdown = getTradeBreakdown({
    releaseTransaction: txHex,
    releaseAddress,
    inputAmount,
    isRegtest,
  });

  const tradeAmount = breakdown.totalAmount - breakdown.peachFee;
  const explorerBase = isRegtest
    ? "https://electrum-regtest.peachbitcoin.com"
    : "https://mempool.space";
  const explorerUrl = releaseTxId ? `${explorerBase}/tx/${releaseTxId}` : null;

  const statusText =
    !breakdown.ok && fetchState === "loading"
      ? "loading breakdown…"
      : !breakdown.ok && fetchState === "error"
        ? "could not load breakdown"
        : !breakdown.ok
          ? "transaction not yet available"
          : null;

  return (
    <div className="tc-modal-backdrop" onClick={onClose}>
      <div className="bi-modal-card" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="tc-close"
          onClick={onClose}
          aria-label="Close"
        >
          ✕
        </button>

        <div className="tb-headline">trade breakdown</div>

        <div className="bi-row">
          <div className="bi-row-label">seller amount</div>
          <div className="bi-row-value">
            <SatsAmount sats={breakdown.totalAmount} size="sm" />
          </div>
        </div>
        <div className="bi-row">
          <div className="bi-row-label">Peach fees</div>
          <div className="bi-row-value">
            <SatsAmount sats={breakdown.peachFee} size="sm" />
          </div>
        </div>
        <div className="bi-row">
          <div className="bi-row-label">trade amount</div>
          <div className="bi-row-value">
            <SatsAmount sats={tradeAmount} size="sm" />
          </div>
        </div>
        <div className="bi-row">
          <div className="bi-row-label">network fees</div>
          <div className="bi-row-value">
            <SatsAmount sats={breakdown.networkFee} size="sm" />
          </div>
        </div>
        <div className="bi-row">
          <div className="bi-row-label">you get</div>
          <div className="bi-row-value">
            <SatsAmount sats={breakdown.amountReceived} size="sm" />
          </div>
        </div>

        {statusText && <div className="tb-status">{statusText}</div>}

        {explorerUrl && (
          <a
            className="tb-explorer"
            href={explorerUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            view in explorer ↗
          </a>
        )}
      </div>
    </div>
  );
}

// ─── CHAT PANEL ───────────────────────────────────────────────────────────────
export function ChatPanel({
  messages,
  disabled,
  status,
  onSend,
  onOpenDispute,
  hasMore,
  loadingMore,
  onLoadOlder,
  counterpartyPeachId,
  role,
}) {
  const disputeOpen =
    status === "dispute" || status === "disputeWithoutEscrowFunded";
  const [text, setText] = useState("");
  const [localMsgs, setLocalMsgs] = useState(messages);
  const [newCount, setNewCount] = useState(0);
  const messagesRef = useRef(null);
  const prevScrollHeight = useRef(0);
  const isAtBottomRef = useRef(true);
  const seenIdsRef = useRef(new Set());
  const forceScrollRef = useRef(true);

  useEffect(() => {
    setLocalMsgs(messages);
  }, [messages]);

  // Scroll behavior: auto-scroll only when user is at bottom, otherwise track unread count.
  useEffect(() => {
    if (!messagesRef.current) return;
    const el = messagesRef.current;

    // Prepend branch: preserve relative position when older history loads.
    if (
      prevScrollHeight.current &&
      el.scrollHeight > prevScrollHeight.current
    ) {
      el.scrollTop = el.scrollHeight - prevScrollHeight.current;
      prevScrollHeight.current = 0;
      return;
    }

    // Count newly-arrived incoming messages (skip own messages and already-seen ids).
    let incomingDelta = 0;
    for (const m of localMsgs) {
      if (!seenIdsRef.current.has(m.id)) {
        seenIdsRef.current.add(m.id);
        if (m.from !== "me") incomingDelta += 1;
      }
    }

    // Force scroll: initial mount or after the user pressed Send.
    if (forceScrollRef.current) {
      el.scrollTop = el.scrollHeight;
      forceScrollRef.current = false;
      isAtBottomRef.current = true;
      setNewCount(0);
      return;
    }

    if (isAtBottomRef.current) {
      el.scrollTop = el.scrollHeight;
      setNewCount(0);
    } else if (incomingDelta > 0) {
      setNewCount((c) => c + incomingDelta);
    }
  }, [localMsgs]);

  // Track scroll position: load older near top, clear pill once back at bottom.
  useEffect(() => {
    const el = messagesRef.current;
    if (!el) return;
    function onScroll() {
      if (el.scrollTop < 40 && hasMore && !loadingMore) {
        prevScrollHeight.current = el.scrollHeight;
        onLoadOlder?.();
      }
      const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 50;
      isAtBottomRef.current = atBottom;
      if (atBottom) setNewCount(0);
    }
    el.addEventListener("scroll", onScroll);
    return () => el.removeEventListener("scroll", onScroll);
  }, [hasMore, loadingMore, onLoadOlder]);

  async function send() {
    if (!text.trim() || disabled) return;
    forceScrollRef.current = true;
    const msg = text.trim();
    const tempId = Date.now();
    // Optimistic UI — show immediately
    setLocalMsgs((prev) => [
      ...prev,
      { id: tempId, from: "me", text: msg, ts: Date.now(), optimistic: true },
    ]);
    setText("");
    // Send via API if callback provided
    if (onSend) {
      const ok = await onSend(msg);
      // Mark as sent (remove optimistic flag) or show error
      setLocalMsgs((prev) =>
        prev.map((m) =>
          m.id === tempId ? { ...m, optimistic: false, failed: !ok } : m,
        ),
      );
    }
  }
  function handleKey(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  }

  return (
    <div className="chat-panel" style={{ position: "relative" }}>
      {/* Disabled overlay */}
      {disabled && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            zIndex: 10,
            background: "rgba(244,238,235,0.82)",
            backdropFilter: "blur(2px)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            pointerEvents: "all",
          }}
        >
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: "50%",
              background: "var(--black-10)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <IconLock />
          </div>
          <div
            style={{
              fontSize: ".85rem",
              fontWeight: 700,
              color: "var(--black-65)",
              textAlign: "center",
              maxWidth: 240,
              lineHeight: 1.5,
            }}
          >
            Chat disabled while waiting for seller to fund escrow
          </div>
        </div>
      )}

      <TradingRulesCard
        disputeOpen={disputeOpen}
        disabled={disabled}
        onOpenDispute={onOpenDispute}
      />

      <div className="chat-enc-notice">
        <IconLock /> End-to-end encrypted
      </div>

      <div className="chat-messages" ref={messagesRef}>
        {loadingMore && (
          <div
            style={{
              textAlign: "center",
              padding: "8px 0",
              fontSize: ".78rem",
              color: "var(--black-65)",
              fontWeight: 600,
            }}
          >
            Loading…
          </div>
        )}
        {localMsgs.map((msg) => {
          // Synthetic client-side warning (e.g. Revolut chargeback notice).
          // Distinct from API system messages — no timestamp, prominent styling.
          if (msg.kind === "pm-warning") {
            return (
              <div key={msg.id} className="chat-pm-warning-row">
                <div className="chat-pm-warning-header">
                  <span className="chat-pm-warning-icon">
                    <IconAlert />
                  </span>
                  {msg.title}
                </div>
                <div className="chat-pm-warning-text">{msg.text}</div>
              </div>
            );
          }
          // System messages render as a centred notice, not a chat bubble.
          // We trust either the API flag (from === "system") or the i18n key prefix.
          const isSystem =
            msg.from === "system" || isSystemMessageKey(msg.text);
          if (isSystem) {
            const resolved = resolveSystemMessage(msg.text, {
              counterpartyPeachId,
            });
            return (
              <div key={msg.id} className="chat-system-row">
                <div className="chat-system-label">
                  <IconInfo /> Peach system message
                </div>
                <div className="chat-system-text">{resolved}</div>
                <div className="chat-system-ts">{relTime(msg.ts)}</div>
              </div>
            );
          }
          // Mediator's typed messages: centred notice, distinct from both the
          // counterpart bubble and the automated system notices above.
          if (msg.from === "mediator") {
            return (
              <div key={msg.id} className="chat-mediator-row">
                <div className="chat-mediator-label">
                  <IconDispute /> Peach mediator
                </div>
                <div className="chat-mediator-text">{msg.text}</div>
                <div className="chat-mediator-ts">{relTime(msg.ts)}</div>
              </div>
            );
          }
          const isMe = msg.from === "me";
          // Only flag messages from the counterparty (not the logged-in user),
          // and only when that counterparty is the buyer — i.e. we are the seller.
          const isSuspicious =
            !isMe &&
            role === "seller" &&
            typeof msg.text === "string" &&
            msg.text.toLowerCase().includes("veem");
          return (
            <div
              key={msg.id}
              className={`chat-bubble-row${isMe ? " chat-bubble-row-me" : ""}`}
            >
              <div
                className={`chat-bubble${isMe ? " chat-bubble-me" : " chat-bubble-them"}`}
              >
                <div className="chat-text">{msg.text}</div>
                <div className="chat-ts">
                  {relTime(msg.ts)}
                  {msg.optimistic && (
                    <span style={{ opacity: 0.6 }}> · sending…</span>
                  )}
                  {msg.failed && (
                    <span style={{ color: "var(--error)" }}>
                      {" "}
                      · failed to send
                    </span>
                  )}
                </div>
              </div>
              {isSuspicious && (
                <div className="chat-scam-warning">
                  This message looks suspicious. Scammers ask for alternative
                  payment methods.
                </div>
              )}
            </div>
          );
        })}
      </div>

      {newCount > 0 && (
        <button
          type="button"
          className="chat-new-pill"
          onClick={() => {
            const el = messagesRef.current;
            if (el) el.scrollTop = el.scrollHeight;
            setNewCount(0);
          }}
        >
          ↓ {newCount} new {newCount === 1 ? "message" : "messages"}
        </button>
      )}

      <div className="chat-input-row">
        <textarea
          className="chat-input"
          placeholder="Send an encrypted message…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKey}
          rows={1}
          disabled={disabled}
        />
        <button
          className="chat-send-btn"
          onClick={send}
          disabled={!text.trim() || disabled}
          style={{ opacity: text.trim() && !disabled ? 1 : 0.45 }}
        >
          <IconSend />
        </button>
      </div>
    </div>
  );
}
