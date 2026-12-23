// ─── TRADES DASHBOARD — MATCHES POPUP ──────────────────────────────────────
// Extracted from peach-trades-dashboard.jsx
// Contains: MatchesPopup component + helper functions used by the popup
//           and by the main component's fetch logic.
// ─────────────────────────────────────────────────────────────────────────────
import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { SatsAmount, IcoBtc } from "../../components/BitcoinAmount.jsx";
import { relTime as relativeTime, formatTradeId } from "../../utils/format.js";
import Avatar from "../../components/Avatar.jsx";
import RepeatTraderBadge from "../../components/RepeatTraderBadge.jsx";
import { Badge, satsToFiat } from "./components.jsx";
import PeachRating from "../../components/PeachRating.jsx";
import { toPeaches } from "../../utils/format.js";
import { STATUS_CONFIG } from "../../data/statusConfig.js";
import { methodDisplayName } from "../../data/paymentMethodMeta.js";
import { getProvenPgpPublicKeys } from "../../utils/pgpKeyProof.js";
import {
  decryptPGPMessage,
  decryptSymmetric,
  encryptSymmetric,
  signPGPMessage,
} from "../../utils/pgp.js";
import { fetchWithSessionCheck } from "../../utils/sessionGuard.js";

// ─── PRE-CONTRACT CHAT READ TRACKING (localStorage) ──────────────────────────
// Keyed per-chat (offerType:offerId:userId) → highest-seen tradeRequester msg id.
// Pure client-side: pre-contract chat has no mark-as-read API endpoint.
const CHAT_READ_LS_KEY = "peach_match_chat_read";
function loadChatReadMap() {
  try { return JSON.parse(localStorage.getItem(CHAT_READ_LS_KEY)) || {}; } catch { return {}; }
}
function saveChatReadMap(map) {
  try { localStorage.setItem(CHAT_READ_LS_KEY, JSON.stringify(map)); } catch { /* quota or serialization */ }
}
function getChatKey(offerType, offerId, userId) {
  return `${offerType}:${offerId}:${userId}`;
}

// ─── ICONS (chat) ────────────────────────────────────────────────────────────
const IconChat = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M2.5 3h11a1 1 0 011 1v7a1 1 0 01-1 1H5l-3 2.5V4a1 1 0 011-1z" />
  </svg>
);
const IconSend = () => (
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
const IconLock = () => (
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

// ─── HELPER FUNCTIONS (also used by index.jsx fetch logic) ──────────────────

// Re-export for backwards compatibility (other files import from here)
export { formatTradeId } from "../../utils/format.js";

export function formatPeachName(rawId) {
  if (!rawId || rawId === "unknown") return "Unknown";
  // "03c292c382..." → "Peach03C292C3" (first 8 hex chars, uppercase)
  return "Peach" + rawId.slice(0, 8).toUpperCase();
}

export function transformMatch(apiMatch) {
  const u = apiMatch.user ?? {};
  const peachId = u.id ?? "unknown";
  const displayName = formatPeachName(peachId);
  const badges = (u.medals ?? []).map((m) => {
    if (m === "fastTrader") return "fast";
    if (m === "superTrader") return "supertrader";
    return m;
  });
  const rawDisputes = u.disputes;
  const disputes =
    typeof rawDisputes === "object" && rawDisputes
      ? rawDisputes
      : {
          opened: typeof rawDisputes === "number" ? rawDisputes : 0,
          won: 0,
          lost: 0,
          resolved: 0,
        };
  const mop = apiMatch.meansOfPayment ?? {};
  const currencies = Object.keys(mop);
  const methods = [...new Set(Object.values(mop).flat())];
  return {
    offerId: apiMatch.offerId,
    requestedAt: new Date(apiMatch.creationDate ?? Date.now()).getTime(),
    user: {
      peachId,
      name: displayName,
      rep: u.peachRating ?? (u.rating != null ? toPeaches(u.rating) : 0),
      trades: u.trades ?? 0,
      badges,
      disputes,
    },
    amount: apiMatch.amount ?? 0,
    premium: apiMatch.premium ?? 0,
    methods,
    currencies,
    _raw: {
      matchedPrice: apiMatch.matchedPrice,
      prices: apiMatch.prices,
      selectedCurrency: apiMatch.selectedCurrency,
      selectedPaymentMethod: apiMatch.selectedPaymentMethod,
      symmetricKeyEncrypted: apiMatch.symmetricKeyEncrypted,
      symmetricKeySignature: apiMatch.symmetricKeySignature,
      instantTrade: apiMatch.instantTrade,
      // only keys the counterparty proved they own: we encrypt to these
      pgpPublicKeys: getProvenPgpPublicKeys({ userId: u.id, pgpPublicKeys: u.pgpPublicKeys }),
    },
  };
}

export function transformTradeRequest(tr, offer, userProfile) {
  const peachId = tr.userId ?? "unknown";
  const displayName = formatPeachName(peachId);
  const u = userProfile ?? {};
  const badges = (u.medals ?? []).map((m) => {
    if (m === "fastTrader") return "fast";
    if (m === "superTrader") return "supertrader";
    return m;
  });
  const rawDisputes = u.disputes;
  const disputes =
    typeof rawDisputes === "object" && rawDisputes
      ? rawDisputes
      : {
          opened: typeof rawDisputes === "number" ? rawDisputes : 0,
          won: 0,
          lost: 0,
          resolved: 0,
        };
  return {
    offerId: String(tr.id), // trade request ID
    requestedAt: new Date(tr.creationDate ?? Date.now()).getTime(),
    user: {
      peachId,
      name: displayName,
      rep: u.peachRating ?? (u.rating != null ? toPeaches(u.rating) : 0),
      trades: u.trades ?? 0,
      badges,
      disputes,
    },
    amount: offer.amount ?? 0,
    premium: offer.premium ?? 0,
    methods: tr.paymentMethod ? [tr.paymentMethod] : [],
    currencies: tr.currency ? [tr.currency] : [],
    _raw: {
      matchedPrice: tr.price,
      prices: tr.currency ? { [tr.currency]: tr.price } : {},
      selectedCurrency: tr.currency,
      selectedPaymentMethod: tr.paymentMethod,
      symmetricKeyEncrypted: tr.symmetricKeyEncrypted,
      symmetricKeySignature: tr.symmetricKeySignature,
      instantTrade: false,
      pgpPublicKeys: [],
      // v069-specific: counterparty already sent their encrypted payment data
      paymentDataEncrypted: tr.paymentDataEncrypted,
      paymentDataSignature: tr.paymentDataSignature,
      // Plaintext hash bucket the requester emitted alongside the encrypted
      // PM payload — carries `country` / `isMpesa` markers visible pre-decrypt.
      // Backend may echo it under either field name, so keep both.
      paymentDataHashed: tr.paymentDataHashed,
      paymentData: tr.paymentData,
      // Sell offers: the buyer's trade details (encrypted to us) and their
      // signature, countersigned by us on accept.
      encryptedTradeDetails: tr.encryptedTradeDetails,
      encryptedTradeDetailsBuyerSignature: tr.encryptedTradeDetailsBuyerSignature,
      // Buy offers: the seller wrote them, we (the buyer) countersign on accept.
      encryptedTradeDetailsSellerSignature: tr.encryptedTradeDetailsSellerSignature,
      // only keys the requester proved they own: they vouch for the
      // trade details signature we countersign
      requesterPgpPublicKeys: getProvenPgpPublicKeys({
        userId: tr.userId,
        pgpPublicKeys: u.pgpPublicKeys,
      }),
      isTradeRequest: true, // flag to use v069 accept endpoint
      tradeRequestUserId: peachId,
    },
  };
}

// ─── MATCHES POPUP COMPONENT ────────────────────────────────────────────────
// Props:
//   trade           — the offer object that the popup is showing matches for
//   matches         — array of match objects
//   matchDetail     — currently selected match (detail view) or null
//   matchConfirm    — match pending confirmation or null
//   matchError      — error message or null
//   matchesLoading  — boolean
//   setMatchDetail  — setter
//   setMatchConfirm — setter
//   onClose         — close popup handler
//   onSkip          — (trade, match) handler (system matches)
//   onReject        — (trade, match) handler (v069 trade requests)
//   onAccept        — (trade, match) handler
//   onConfirmAccept — (trade, match) handler
//   offerDetails    — /v1/offer/:id/details payload (sell only) or null
//   refundWalletInfo — { label, address|null } or null (sell only)
//   escrowAddress   — string or null (sell only)
// ─────────────────────────────────────────────────────────────────────────────
export default function MatchesPopup({
  trade,
  matches,
  matchDetail,
  matchConfirm,
  matchError,
  matchesLoading,
  setMatchDetail,
  setMatchConfirm,
  onClose,
  onSkip,
  onReject,
  onAccept,
  onConfirmAccept,
  offerDetails = null,
  refundWalletInfo = null,
  escrowAddress = null,
}) {
  const auth = window.__PEACH_AUTH__ ?? null;
  const isBuy = trade.direction === "buy";
  const navigate = useNavigate();
  const goToUser = (peachId) => {
    if (peachId && peachId !== "unknown") navigate(`/user/${peachId}`);
  };

  // ── Offer summary collapse state ──
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [copiedEscrow, setCopiedEscrow] = useState(false);
  const [copiedRefund, setCopiedRefund] = useState(false);

  // ── Chat state (local to popup) ──
  const [chatMatch, setChatMatch] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatSymKey, setChatSymKey] = useState(null);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatText, setChatText] = useState("");
  const [chatSending, setChatSending] = useState(false);
  const messagesRef = useRef(null);

  // ── Unread dot state ──
  // Map: offerId → { count, latestMessageId }
  const [unreadMatchCounts, setUnreadMatchCounts] = useState(new Map());

  // Decrypted PM flags per incoming trade request (offerId → { isMpesa }).
  // We decrypt the requester's PM blob on-demand so the buy-offer-side M-Pesa
  // notice can render even when the backend doesn't echo the plaintext hash
  // bucket back in the trade-request list.
  const [tradeRequestPMFlags, setTradeRequestPMFlags] = useState({});
  useEffect(() => {
    if (!auth?.pgpPrivKey) return;
    let cancelled = false;
    const toLoad = matches.filter(
      (m) =>
        m._raw?.isTradeRequest &&
        m._raw?.paymentDataEncrypted &&
        m._raw?.symmetricKeyEncrypted &&
        tradeRequestPMFlags[m.offerId] === undefined,
    );
    if (toLoad.length === 0) return;
    (async () => {
      for (const m of toLoad) {
        try {
          const symKey = await decryptPGPMessage(
            m._raw.symmetricKeyEncrypted,
            auth.pgpPrivKey,
          );
          if (!symKey || cancelled) continue;
          const pmJson = await decryptSymmetric(
            m._raw.paymentDataEncrypted,
            symKey.trim(),
          );
          if (!pmJson || cancelled) continue;
          const data = JSON.parse(pmJson);
          if (cancelled) return;
          setTradeRequestPMFlags((prev) =>
            prev[m.offerId] !== undefined
              ? prev
              : { ...prev, [m.offerId]: { isMpesa: data?.isMpesa === true } },
          );
        } catch {
          if (!cancelled) {
            setTradeRequestPMFlags((prev) =>
              prev[m.offerId] !== undefined ? prev : { ...prev, [m.offerId]: { isMpesa: false } },
            );
          }
        }
      }
    })();
    return () => { cancelled = true; };
  }, [matches, auth?.pgpPrivKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Check for unread messages on each match — runs on matches change AND on a 16s interval.
  // Uses local lastReadMessageId (localStorage) instead of server `seen` field.
  useEffect(() => {
    if (!auth || !matches.length) return;
    const chatMatches = matches.filter(
      (m) => m._raw.symmetricKeyEncrypted && m._raw.tradeRequestUserId,
    );
    if (!chatMatches.length) return;

    const v069Base = auth.baseUrl.replace(/\/v1$/, "/v069");
    const offerType = trade.direction === "buy" ? "buyOffer" : "sellOffer";
    let cancelled = false;

    async function checkUnread() {
      const readMap = loadChatReadMap();
      const results = await Promise.all(
        chatMatches.map(async (m) => {
          try {
            const userId = m._raw.tradeRequestUserId;
            const url = `${v069Base}/${offerType}/${trade.id}/tradeRequestReceived/${userId}/chat`;
            const res = await fetchWithSessionCheck(url, {
              headers: { Authorization: `Bearer ${auth.token}` },
            });
            if (!res.ok) return null;
            const data = await res.json();
            const msgs = Array.isArray(data) ? data : (data.messages ?? data.data ?? []);
            const theirMsgs = msgs.filter((msg) => msg.sender === "tradeRequester");
            if (theirMsgs.length === 0) return null;

            const chatKey = getChatKey(offerType, String(trade.id), userId);
            const lastReadId = readMap[chatKey];
            const latestMessageId = theirMsgs.reduce(
              (max, msg) => (Number(msg.id) > Number(max) ? msg.id : max),
              theirMsgs[0].id,
            );
            const unreadCount = lastReadId === undefined
              ? theirMsgs.length
              : theirMsgs.filter((msg) => Number(msg.id) > Number(lastReadId)).length;
            return unreadCount > 0
              ? [m.offerId, { count: unreadCount, latestMessageId }]
              : null;
          } catch {
            return null;
          }
        }),
      );
      if (cancelled) return;
      setUnreadMatchCounts(new Map(results.filter(Boolean)));
    }

    checkUnread();
    const iv = setInterval(checkUnread, 16000);
    return () => {
      cancelled = true;
      clearInterval(iv);
    };
  }, [matches]);

  // ── Build v069 chat URL for current chat match ──
  function buildChatUrl(match) {
    if (!auth || !match) return null;
    const v069Base = auth.baseUrl.replace(/\/v1$/, "/v069");
    const offerType = trade.direction === "buy" ? "buyOffer" : "sellOffer";
    const userId = match._raw.tradeRequestUserId;
    return `${v069Base}/${offerType}/${trade.id}/tradeRequestReceived/${userId}/chat`;
  }

  // ── Decrypt messages from API response ──
  async function decryptMessages(rawMessages, symKey) {
    const decrypted = [];
    for (const msg of rawMessages) {
      let text = msg.encryptedMessage ?? "";
      try {
        if (text.startsWith("-----BEGIN PGP MESSAGE-----")) {
          text = await decryptSymmetric(text, symKey);
        }
      } catch {
        /* show raw if decryption fails */
      }
      decrypted.push({
        id: msg.id,
        from: msg.sender === "offerOwner" ? "me" : "them",
        text,
        ts: new Date(msg.creationDate ?? Date.now()).getTime(),
      });
    }
    return decrypted.sort((a, b) => a.ts - b.ts);
  }

  // ── Fetch & decrypt chat on open ──
  useEffect(() => {
    if (!chatMatch || !auth) return;
    let cancelled = false;

    async function load() {
      setChatLoading(true);
      setChatMessages([]);
      setChatSymKey(null);
      try {
        // Decrypt symmetric key from the trade request
        const symKey = await decryptPGPMessage(
          chatMatch._raw.symmetricKeyEncrypted,
          auth.pgpPrivKey,
        );
        if (cancelled) return;
        setChatSymKey(symKey);

        // Fetch messages
        const url = buildChatUrl(chatMatch);
        const res = await fetchWithSessionCheck(url, {
          headers: { Authorization: `Bearer ${auth.token}` },
        });
        if (cancelled) return;
        if (res.ok) {
          const data = await res.json();
          const msgs = Array.isArray(data)
            ? data
            : (data.messages ?? data.data ?? []);
          const decrypted = await decryptMessages(msgs, symKey);
          if (!cancelled) setChatMessages(decrypted);

          // Persist read-state: highest-id tradeRequester message in this chat.
          // Belt-and-suspenders alongside the click-handler save (catches messages
          // that arrived between detection-poll and chat-load).
          const theirMsgs = msgs.filter((msg) => msg.sender === "tradeRequester");
          if (theirMsgs.length > 0) {
            const offerType = trade.direction === "buy" ? "buyOffer" : "sellOffer";
            const chatKey = getChatKey(offerType, String(trade.id), chatMatch._raw.tradeRequestUserId);
            const maxId = theirMsgs.reduce(
              (max, msg) => (Number(msg.id) > Number(max) ? msg.id : max),
              theirMsgs[0].id,
            );
            const readMap = loadChatReadMap();
            readMap[chatKey] = maxId;
            saveChatReadMap(readMap);
          }
        }
      } catch (err) {
        console.error("Pre-contract chat load error:", err);
      }
      if (!cancelled) setChatLoading(false);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [chatMatch]);

  // ── Poll for new messages every 5s ──
  useEffect(() => {
    if (!chatMatch || !chatSymKey || !auth) return;
    const url = buildChatUrl(chatMatch);
    const iv = setInterval(async () => {
      try {
        const res = await fetchWithSessionCheck(url, {
          headers: { Authorization: `Bearer ${auth.token}` },
        });
        if (!res.ok) return;
        const data = await res.json();
        const msgs = Array.isArray(data)
          ? data
          : (data.messages ?? data.data ?? []);
        const decrypted = await decryptMessages(msgs, chatSymKey);
        setChatMessages((prev) => {
          const ids = new Set(
            prev.filter((m) => m.optimistic).map((m) => m.id),
          );
          const merged = [...prev.filter((m) => m.optimistic)];
          for (const msg of decrypted) {
            if (!ids.has(msg.id)) merged.push(msg);
          }
          merged.sort((a, b) => a.ts - b.ts);
          return merged;
        });

        // Keep read-state current as new messages arrive while chat is open.
        const theirMsgs = msgs.filter((msg) => msg.sender === "tradeRequester");
        if (theirMsgs.length > 0) {
          const offerType = trade.direction === "buy" ? "buyOffer" : "sellOffer";
          const chatKey = getChatKey(offerType, String(trade.id), chatMatch._raw.tradeRequestUserId);
          const maxId = theirMsgs.reduce(
            (max, msg) => (Number(msg.id) > Number(max) ? msg.id : max),
            theirMsgs[0].id,
          );
          const readMap = loadChatReadMap();
          if (readMap[chatKey] === undefined || Number(maxId) > Number(readMap[chatKey])) {
            readMap[chatKey] = maxId;
            saveChatReadMap(readMap);
          }
        }
      } catch {
        /* silent */
      }
    }, 5000);
    return () => clearInterval(iv);
  }, [chatMatch, chatSymKey]);

  // ── Scroll to bottom on new messages ──
  useEffect(() => {
    if (messagesRef.current) {
      messagesRef.current.scrollTop = messagesRef.current.scrollHeight;
    }
  }, [chatMessages]);

  // ── Send message ──
  async function handleSendChat() {
    if (!chatText.trim() || chatSending || !chatSymKey || !auth) return;
    const plaintext = chatText.trim();
    const tempId = Date.now();

    // Optimistic UI
    setChatMessages((prev) => [
      ...prev,
      {
        id: tempId,
        from: "me",
        text: plaintext,
        ts: Date.now(),
        optimistic: true,
      },
    ]);
    setChatText("");
    setChatSending(true);

    try {
      const encrypted = await encryptSymmetric(plaintext, chatSymKey);
      const signature = await signPGPMessage(plaintext, auth.pgpPrivKey);
      const url = buildChatUrl(chatMatch);
      const res = await fetchWithSessionCheck(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${auth.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ messageEncrypted: encrypted, signature }),
      });
      setChatMessages((prev) =>
        prev.map((m) =>
          m.id === tempId ? { ...m, optimistic: false, failed: !res.ok } : m,
        ),
      );
    } catch {
      setChatMessages((prev) =>
        prev.map((m) =>
          m.id === tempId ? { ...m, optimistic: false, failed: true } : m,
        ),
      );
    }
    setChatSending(false);
  }

  function handleChatKey(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendChat();
    }
  }

  // ── Confirmation dialog ──
  if (matchConfirm) {
    const m = matchConfirm;
    return (
      <div className="matches-overlay" onClick={onClose}>
        <div className="matches-popup" onClick={(e) => e.stopPropagation()}>
          <div className="matches-header">
            <span style={{ fontWeight: 800, fontSize: "1.05rem" }}>
              Confirm trade
            </span>
            <button className="matches-close" onClick={onClose}>
              ✕
            </button>
          </div>
          <div style={{ padding: "20px 24px", textAlign: "center" }}>
            <Avatar peachId={m.user.peachId} size={56} />
            <div style={{ fontWeight: 800, fontSize: "1rem", marginTop: 12 }}>
              Accept trade with {m.user.name}?
            </div>
            <div
              style={{
                fontSize: ".82rem",
                color: "var(--black-65)",
                marginTop: 6,
              }}
            >
              This will create a contract. Other trade requests will be
              automatically declined.
            </div>
            <div
              style={{
                display: "flex",
                gap: 10,
                marginTop: 20,
                justifyContent: "center",
              }}
            >
              <button
                className="match-btn-skip"
                onClick={() => setMatchConfirm(null)}
              >
                Cancel
              </button>
              <button
                className="match-btn-accept"
                onClick={() => onConfirmAccept(trade, m)}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── Chat view ──
  if (chatMatch) {
    const m = chatMatch;
    return (
      <div className="matches-overlay" onClick={onClose}>
        <div
          className="matches-popup matches-popup-chat"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="matches-header">
            <button
              className="matches-back"
              onClick={() => {
                setChatMatch(null);
                setChatSymKey(null);
              }}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <polyline points="10,2 4,8 10,14" />
              </svg>
            </button>
            <Avatar peachId={m.user.peachId} size={28} />
            <span
              style={{
                fontWeight: 800,
                fontSize: ".95rem",
                flex: 1,
                minWidth: 0,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {m.user.name}
            </span>
            <button className="matches-close" onClick={onClose}>
              ✕
            </button>
          </div>

          <div className="chat-enc-notice">
            <IconLock /> End-to-end encrypted
          </div>

          <div className="precontract-chat-messages" ref={messagesRef}>
            {chatLoading && (
              <div
                style={{
                  textAlign: "center",
                  padding: "24px 0",
                  fontSize: ".82rem",
                  color: "var(--black-65)",
                  fontWeight: 600,
                }}
              >
                Loading messages\u2026
              </div>
            )}
            {!chatLoading && chatMessages.length === 0 && (
              <div
                style={{
                  textAlign: "center",
                  padding: "24px 0",
                  fontSize: ".82rem",
                  color: "var(--black-50)",
                  fontWeight: 600,
                }}
              >
                No messages yet
              </div>
            )}
            {chatMessages.map((msg) => {
              const isMe = msg.from === "me";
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
                      {relativeTime(msg.ts)}
                      {msg.optimistic && (
                        <span style={{ opacity: 0.6 }}> · sending\u2026</span>
                      )}
                      {msg.failed && (
                        <span style={{ color: "var(--error)" }}>
                          {" "}
                          · failed to send
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="chat-input-row">
            <textarea
              className="chat-input"
              placeholder="Send an encrypted message..."
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              onKeyDown={handleChatKey}
              rows={1}
            />
            <button
              className="chat-send-btn"
              onClick={handleSendChat}
              disabled={!chatText.trim() || chatSending}
              style={{ opacity: chatText.trim() && !chatSending ? 1 : 0.45 }}
            >
              <IconSend />
            </button>
          </div>

          <div className="precontract-chat-accept-bar">
            <button
              className="match-btn-accept"
              style={{ width: "100%" }}
              onClick={() => {
                onAccept(trade, m);
                setChatMatch(null);
                setChatSymKey(null);
              }}
            >
              Accept trade
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── Detail view ──
  if (matchDetail) {
    const m = matchDetail;
    const reqAgo = relativeTime(m.requestedAt);
    return (
      <div className="matches-overlay" onClick={onClose}>
        <div className="matches-popup" onClick={(e) => e.stopPropagation()}>
          <div className="matches-header">
            <button
              className="matches-back"
              onClick={() => setMatchDetail(null)}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <polyline points="10,2 4,8 10,14" />
              </svg>
            </button>
            <span style={{ fontWeight: 800, fontSize: "1.05rem" }}>
              Review trader
            </span>
            <button className="matches-close" onClick={onClose}>
              ✕
            </button>
          </div>
          <div style={{ padding: "16px 24px 24px" }}>
            {/* Peer profile */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 8,
                marginBottom: 20,
              }}
            >
              <Avatar peachId={m.user.peachId} size={56} />
              <button
                type="button"
                onClick={() => goToUser(m.user.peachId)}
                style={{
                  background: "none",
                  border: "none",
                  padding: 0,
                  cursor: "pointer",
                  color: "var(--primary)",
                  fontWeight: 800,
                  fontSize: "1rem",
                  textDecoration: "underline",
                }}
              >
                {m.user.name}
              </button>
              <PeachRating rep={m.user.rep} size={20} trades={m.user.trades} />
              <span style={{ fontSize: ".82rem", color: "var(--black-65)" }}>
                {m.user.trades} trades
              </span>
              <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                {m.user.badges.includes("supertrader") && (
                  <Badge label="supertrader" icon="☆" />
                )}
                {m.user.badges.includes("fast") && (
                  <Badge label="fast" icon="⚡" />
                )}
                {m.user.badges.includes("vipSeller") && (
                  <Badge label="VIP seller" icon="🛡️" />
                )}
                <RepeatTraderBadge userId={m.user.peachId} />
              </div>
            </div>
            {/* Trade terms */}
            <div className="match-detail-terms">
              <div className="match-detail-row">
                <span className="match-detail-label">Amount</span>
                <SatsAmount sats={m.amount} />
              </div>
              {(() => {
                const cur = m.currencies[0] ?? "EUR";
                const sym = cur === "CHF" ? "CHF " : cur === "GBP" ? "£" : "€";
                const matchedPrice = m._raw.matchedPrice;
                return (
                  <div className="match-detail-row">
                    <span className="match-detail-label">You pay</span>
                    <span style={{ fontWeight: 700 }}>
                      {sym}
                      {matchedPrice != null
                        ? Number(matchedPrice).toLocaleString("de-DE", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })
                        : satsToFiat(m.amount)}
                    </span>
                  </div>
                );
              })()}
              <div className="match-detail-row">
                <span className="match-detail-label">Premium</span>
                <span
                  style={{
                    fontWeight: 700,
                    color:
                      m.premium < 0
                        ? "var(--success)"
                        : m.premium > 0
                          ? "var(--error)"
                          : "var(--black)",
                  }}
                >
                  {m.premium > 0 ? "+" : ""}
                  {m.premium.toFixed(2)}%
                </span>
              </div>
              <div className="match-detail-row">
                <span className="match-detail-label">Payment</span>
                <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                  {m.methods.map((pm) => {
                    const country =
                      m._raw?.paymentDataHashed?.[pm]?.country ||
                      m._raw?.paymentData?.[pm]?.country;
                    return (
                      <span key={pm} className="tag tag-method">
                        {methodDisplayName(pm)}{country ? ` (${country})` : ""}
                      </span>
                    );
                  })}
                  {m.currencies.map((c) => (
                    <span key={c} className="tag tag-currency">
                      {c}
                    </span>
                  ))}
                </div>
              </div>
              <div className="match-detail-row">
                <span className="match-detail-label">Requested</span>
                <span style={{ fontSize: ".82rem", color: "var(--black-65)" }}>
                  {reqAgo}
                </span>
              </div>
            </div>
            {/* Error */}
            {matchError && (
              <div
                style={{
                  background: "var(--error-bg)",
                  color: "var(--error)",
                  borderRadius: 10,
                  padding: "8px 14px",
                  fontSize: ".82rem",
                  fontWeight: 600,
                  marginTop: 12,
                }}
              >
                {matchError}
              </div>
            )}
            {/* M-Pesa notice — buy offer side: incoming trade request from a
                seller whose payment method was created with the M-Pesa
                alternative. The buyer must pay through the m-pesa flow inside
                their own Wise / Revolut. */}
            {(() => {
              if (!m._raw?.isTradeRequest) return null;
              if (trade.direction !== "buy") return null;
              const pmType = m.methods?.[0];
              if (!pmType) return null;
              const isMpesa =
                m._raw?.paymentDataHashed?.[pmType]?.isMpesa === true ||
                m._raw?.paymentData?.[pmType]?.isMpesa === true ||
                tradeRequestPMFlags[m.offerId]?.isMpesa === true;
              if (!isMpesa) return null;
              return (
                <div style={{
                  marginTop: 12,
                  padding: "10px 12px",
                  background: "var(--primary-mild)",
                  borderRadius: 10,
                  fontSize: ".78rem",
                  fontWeight: 600,
                  color: "var(--black-80, var(--black))",
                  lineHeight: 1.45,
                }}>
                  Attention — this trader expects you to send the money using the
                  {" "}<strong>M-Pesa alternative</strong> on your {methodDisplayName(pmType)} app.
                </div>
              );
            })()}
            {/* Actions */}
            <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
              {m._raw?.isTradeRequest ? (
                <button
                  className="match-btn-reject"
                  onClick={() => onReject(trade, m)}
                >
                  Reject
                </button>
              ) : (
                <button
                  className="match-btn-skip"
                  onClick={() => onSkip(trade, m)}
                >
                  Skip
                </button>
              )}
              <button
                className="match-btn-accept"
                onClick={() => onAccept(trade, m)}
              >
                Accept trade
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── List view ──
  return (
    <div className="matches-overlay" onClick={onClose}>
      <div className="matches-popup" onClick={(e) => e.stopPropagation()}>
        <div className="matches-header">
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: "1.05rem" }}>
              Trade requests
            </div>
            <div
              style={{
                fontSize: ".72rem",
                fontFamily: "monospace",
                color: "var(--black-50)",
                marginTop: 1,
              }}
            >
              {formatTradeId(trade.id, "offer")}
            </div>
          </div>
          <button className="matches-close" onClick={onClose}>
            ✕
          </button>
        </div>
        {/* Offer summary — collapsible tinted card */}
        {(() => {
          const livePrices = !isBuy
            ? offerDetails?.prices && Object.keys(offerDetails.prices).length > 0
              ? offerDetails.prices
              : null
            : trade.prices && Object.keys(trade.prices).length > 0
              ? trade.prices
              : null;
          const criteria =
            offerDetails?.instantTradeCriteria ?? trade.instantTradeCriteria ?? null;
          const instantTradeOn = offerDetails
            ? !!(
                offerDetails.paymentData &&
                Object.values(offerDetails.paymentData).some((d) => d && d.encrypted)
              )
            : !!trade.instantTrade;
          const BADGE_LABELS = {
            fastTrader: "Fast trader",
            superTrader: "Super trader",
            ambassador: "Early adopter",
          };
          const attrChips = [];
          if (instantTradeOn) attrChips.push("⚡ Instant trade");
          if (criteria) {
            if ((criteria.minTrades ?? 0) > 0) attrChips.push("No new users");
            if ((criteria.minReputation ?? -1) > 0.5)
              attrChips.push("Min reputation 4.5");
            for (const b of criteria.badges ?? []) {
              attrChips.push(BADGE_LABELS[b] ?? b);
            }
          }
          if (trade.experienceLevel === "experiencedUsersOnly")
            attrChips.push("Experienced users only");
          if (trade.experienceLevel === "newUsersOnly")
            attrChips.push("New users only");

          const statusLabel = (
            STATUS_CONFIG[trade.tradeStatus]?.label ?? trade.tradeStatus ?? ""
          )
            .toString()
            .toUpperCase();

          return (
            <div
              style={{
                margin: "0 16px 0",
                background: "var(--primary-mild)",
                borderRadius: 12,
                overflow: "hidden",
              }}
            >
              <button
                type="button"
                onClick={() => setSummaryOpen((v) => !v)}
                aria-expanded={summaryOpen}
                style={{
                  width: "100%",
                  padding: "12px 16px",
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  textAlign: "left",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  fontFamily: "inherit",
                }}
              >
                <div
                  style={{
                    flex: 1,
                    minWidth: 0,
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    flexWrap: "wrap",
                  }}
                >
                  <span
                    className={`direction-badge direction-${isBuy ? "buy" : "sell"}`}
                  >
                    {isBuy ? "BUY" : "SELL"}
                  </span>
                  <SatsAmount sats={trade.amount} />
                  {trade.premium !== undefined && (
                    <span
                      style={{
                        fontSize: ".78rem",
                        fontWeight: 700,
                        color: isBuy
                          ? trade.premium < 0
                            ? "var(--success)"
                            : "var(--error)"
                          : trade.premium > 0
                            ? "var(--success)"
                            : "var(--error)",
                      }}
                    >
                      {trade.premium > 0 ? "+" : ""}
                      {trade.premium.toFixed(2)}%
                    </span>
                  )}
                  <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                    {(trade.methods || []).map((m) => (
                      <span key={m} className="tag tag-method">
                        {m}
                      </span>
                    ))}
                  </div>
                </div>
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{
                    flexShrink: 0,
                    color: "var(--black-65)",
                    transform: summaryOpen ? "rotate(90deg)" : "rotate(0deg)",
                    transition: "transform 150ms ease",
                  }}
                >
                  <polyline points="6,3 12,8 6,13" />
                </svg>
              </button>
              {summaryOpen && (
                <div
                  className="offer-detail-body"
                  style={{ padding: "4px 16px 14px" }}
                >
                  <div className="offer-detail-row">
                    <span className="offer-detail-label">Type</span>
                    <span
                      className="offer-detail-value"
                      style={{
                        color: isBuy ? "var(--success)" : "var(--error)",
                      }}
                    >
                      {isBuy ? "Buy" : "Sell"}
                    </span>
                  </div>
                  <div className="offer-detail-row">
                    <span className="offer-detail-label">
                      {isBuy ? "You buy" : "You sell"}
                    </span>
                    <span className="offer-detail-value">
                      <SatsAmount sats={trade.amount} />
                    </span>
                  </div>
                  <div className="offer-detail-row">
                    <span className="offer-detail-label">Premium</span>
                    <span
                      className="offer-detail-value"
                      style={{
                        color:
                          (trade.premium ?? 0) > 0
                            ? "var(--success)"
                            : (trade.premium ?? 0) < 0
                              ? "var(--error)"
                              : "var(--black)",
                      }}
                    >
                      {(trade.premium ?? 0) > 0 ? "+" : ""}
                      {(trade.premium ?? 0).toFixed(1)}%
                    </span>
                  </div>
                  {livePrices && (
                    <div className="offer-detail-row">
                      <span className="offer-detail-label">Live price</span>
                      <span className="offer-detail-value">
                        {Object.entries(livePrices).map(([cur, val]) => (
                          <span key={cur} style={{ marginRight: 8 }}>
                            {cur} {Number(val).toFixed(2)}
                          </span>
                        ))}
                      </span>
                    </div>
                  )}
                  {trade.methods?.length > 0 && (
                    <div className="offer-detail-row">
                      <span className="offer-detail-label">Payment methods</span>
                      <div className="offer-detail-chips">
                        {trade.methods.map((m) => (
                          <span key={m} className="method-chip">
                            {m}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {trade.currencies?.length > 0 && (
                    <div className="offer-detail-row">
                      <span className="offer-detail-label">Currencies</span>
                      <div className="offer-detail-chips">
                        {trade.currencies.map((c) => (
                          <span key={c} className="currency-chip">
                            {c}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {!isBuy && escrowAddress && (
                    <div className="offer-detail-row">
                      <span className="offer-detail-label">Escrow</span>
                      <span
                        className="offer-detail-value"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        <span
                          onClick={() => {
                            navigator.clipboard
                              ?.writeText(escrowAddress)
                              .catch(() => {});
                            setCopiedEscrow(true);
                            setTimeout(() => setCopiedEscrow(false), 1500);
                          }}
                          title="Copy address"
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            cursor: "pointer",
                            color: copiedEscrow
                              ? "var(--success)"
                              : "var(--black-50)",
                          }}
                        >
                          <svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                            <rect x="7" y="7" width="11" height="11" rx="2"/>
                            <path d="M3 13V3h10"/>
                          </svg>
                        </span>
                        <span
                          onClick={() => {
                            navigator.clipboard
                              ?.writeText(escrowAddress)
                              .catch(() => {});
                            setCopiedEscrow(true);
                            setTimeout(() => setCopiedEscrow(false), 1500);
                          }}
                          title={escrowAddress}
                          style={{
                            fontFamily: "monospace",
                            fontSize: ".74rem",
                            color: copiedEscrow
                              ? "var(--success)"
                              : "var(--black)",
                            textDecoration: "underline",
                            cursor: "pointer",
                            userSelect: "all",
                          }}
                        >
                          {copiedEscrow
                            ? "✓ Copied"
                            : `${escrowAddress.slice(0, 6)}…${escrowAddress.slice(-4)}`}
                        </span>
                        <a
                          href={`${escrowAddress.startsWith("bcrt1") ? "https://electrum-regtest.peachbitcoin.com" : "https://mempool.space"}/address/${escrowAddress}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="View on block explorer"
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            color: "var(--primary)",
                            fontSize: ".7rem",
                            fontWeight: 600,
                            textDecoration: "none",
                          }}
                        >
                          view in explorer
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
                      </span>
                    </div>
                  )}
                  {!isBuy && refundWalletInfo && (
                    <div className="offer-detail-row">
                      <span className="offer-detail-label">Refund to</span>
                      <span
                        className="offer-detail-value"
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "flex-end",
                          gap: 2,
                        }}
                      >
                        <span>{refundWalletInfo.label}</span>
                        {refundWalletInfo.address && (
                          <span
                            onClick={() => {
                              navigator.clipboard
                                ?.writeText(refundWalletInfo.address)
                                .catch(() => {});
                              setCopiedRefund(true);
                              setTimeout(() => setCopiedRefund(false), 1500);
                            }}
                            title={refundWalletInfo.address}
                            style={{
                              fontFamily: "monospace",
                              fontSize: ".72rem",
                              color: copiedRefund
                                ? "var(--success)"
                                : "var(--black-65)",
                              cursor: "pointer",
                              userSelect: "all",
                            }}
                          >
                            {copiedRefund
                              ? "✓ Copied"
                              : `${refundWalletInfo.address.slice(0, 6)}…${refundWalletInfo.address.slice(-4)}`}
                          </span>
                        )}
                      </span>
                    </div>
                  )}
                  <div className="offer-detail-row">
                    <span className="offer-detail-label">Status</span>
                    <span className="offer-detail-value">{statusLabel}</span>
                  </div>
                  <div className="offer-detail-row">
                    <span className="offer-detail-label">Advanced options</span>
                    {attrChips.length === 0 ? (
                      <span
                        className="offer-detail-value"
                        style={{ color: "var(--black-50)" }}
                      >
                        None
                      </span>
                    ) : (
                      <div className="offer-detail-chips">
                        {attrChips.map((c, i) => (
                          <span key={`${c}-${i}`} className="method-chip">
                            {c}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })()}
        {/* Count / Loading */}
        <div
          style={{
            padding: "12px 24px 8px",
            fontSize: ".82rem",
            fontWeight: 600,
            color: "var(--black-50)",
          }}
        >
          {matchesLoading && matches.length === 0
            ? "Loading trade requests\u2026"
            : matches.length === 0
              ? "No traders found"
              : `${matches.length} trader${matches.length !== 1 ? "s" : ""} want${matches.length === 1 ? "s" : ""} to trade with you`}
        </div>
        {matchError && (
          <div style={{ padding: "0 24px 12px" }}>
            <div
              style={{
                background: "var(--error-bg)",
                color: "var(--error)",
                borderRadius: 10,
                padding: "8px 14px",
                fontSize: ".82rem",
                fontWeight: 600,
              }}
            >
              {matchError}
            </div>
          </div>
        )}
        {/* Match rows */}
        <div className="match-list">
          {matches.map((m) => {
            const d = m.user.disputes;
            return (
              <div key={m.offerId} className="match-row match-row-expanded">
                {/* Identity + stats */}
                <div className="match-row-top">
                  <Avatar peachId={m.user.peachId} size={36} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        flexWrap: "wrap",
                      }}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          goToUser(m.user.peachId);
                        }}
                        style={{
                          background: "none",
                          border: "none",
                          padding: 0,
                          cursor: "pointer",
                          color: "var(--primary)",
                          fontWeight: 700,
                          fontSize: ".88rem",
                          textDecoration: "underline",
                        }}
                      >
                        {m.user.name}
                      </button>
                      <PeachRating rep={m.user.rep} trades={m.user.trades} />
                      <span
                        style={{
                          fontSize: ".72rem",
                          color: "var(--black-65)",
                          marginLeft: "auto",
                          flexShrink: 0,
                        }}
                      >
                        {relativeTime(m.requestedAt)}
                      </span>
                    </div>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        marginTop: 4,
                        flexWrap: "wrap",
                      }}
                    >
                      <span
                        style={{ fontSize: ".72rem", color: "var(--black-65)" }}
                      >
                        {m.user.trades} trades
                      </span>
                      <span
                        style={{ fontSize: ".72rem", color: "var(--black-50)" }}
                      >
                        {d.opened} opened · {d.won} won · {d.lost} lost
                      </span>
                    </div>
                    <div style={{ display: "flex", gap: 6, marginTop: 4, alignItems: "center", flexWrap: "wrap" }}>
                      {m.user.badges.includes("supertrader") && (
                        <Badge label="supertrader" icon="☆" />
                      )}
                      {m.user.badges.includes("fast") && (
                        <Badge label="fast" icon="⚡" />
                      )}
                      {m.user.badges.includes("vipSeller") && (
                        <Badge label="VIP seller" icon="🛡️" />
                      )}
                      <RepeatTraderBadge userId={m.user.peachId} />
                    </div>
                    {(m.methods?.length > 0 || m.currencies?.length > 0) && (
                      <div
                        style={{
                          display: "flex",
                          gap: 4,
                          flexWrap: "wrap",
                          marginTop: 4,
                        }}
                      >
                        {m.methods.map((pm) => {
                          const country =
                            m._raw?.paymentDataHashed?.[pm]?.country ||
                            m._raw?.paymentData?.[pm]?.country;
                          return (
                            <span key={pm} className="tag tag-method">
                              {methodDisplayName(pm)}{country ? ` (${country})` : ""}
                            </span>
                          );
                        })}
                        {m.currencies.map((c) => (
                          <span key={c} className="tag tag-currency">
                            {c}
                          </span>
                        ))}
                      </div>
                    )}
                    {/* M-Pesa notice — buy offer side: the requester used the
                        m-pesa alternative of their PM, so the buyer must pay
                        via the m-pesa flow inside their own Wise / Revolut. */}
                    {(() => {
                      if (!m._raw?.isTradeRequest) return null;
                      if (trade.direction !== "buy") return null;
                      const pmType = m.methods?.[0];
                      if (!pmType) return null;
                      const isMpesa =
                        m._raw?.paymentDataHashed?.[pmType]?.isMpesa === true ||
                        m._raw?.paymentData?.[pmType]?.isMpesa === true ||
                        tradeRequestPMFlags[m.offerId]?.isMpesa === true;
                      if (!isMpesa) return null;
                      return (
                        <div style={{
                          marginTop: 8,
                          padding: "8px 10px",
                          background: "var(--primary-mild)",
                          borderRadius: 8,
                          fontSize: ".74rem",
                          fontWeight: 600,
                          color: "var(--black-80, var(--black))",
                          lineHeight: 1.4,
                        }}>
                          Attention — this trader expects you to send the money using the
                          {" "}<strong>M-Pesa alternative</strong> on your {methodDisplayName(pmType)} app.
                        </div>
                      );
                    })()}
                  </div>
                </div>
                {/* Actions */}
                <div className="match-row-actions">
                  {m._raw.symmetricKeyEncrypted && (
                    <button
                      className="match-chat-btn-lg"
                      title="Chat"
                      onClick={(e) => {
                        e.stopPropagation();
                        // Persist read-state immediately so the badge stays cleared
                        // across reloads even if the chat-load fetch is slow.
                        const entry = unreadMatchCounts.get(m.offerId);
                        if (entry?.latestMessageId !== undefined) {
                          const offerType = trade.direction === "buy" ? "buyOffer" : "sellOffer";
                          const chatKey = getChatKey(offerType, String(trade.id), m._raw.tradeRequestUserId);
                          const readMap = loadChatReadMap();
                          readMap[chatKey] = entry.latestMessageId;
                          saveChatReadMap(readMap);
                        }
                        setChatMatch(m);
                        setUnreadMatchCounts((prev) => {
                          const next = new Map(prev);
                          next.delete(m.offerId);
                          return next;
                        });
                      }}
                    >
                      <IconChat />
                      Chat
                      {unreadMatchCounts.get(m.offerId)?.count > 0 && (
                        <span className="chat-unread-dot">
                          {unreadMatchCounts.get(m.offerId).count > 9 ? "9+" : unreadMatchCounts.get(m.offerId).count}
                        </span>
                      )}
                    </button>
                  )}
                  <div style={{ flex: 1 }} />
                  {m._raw?.isTradeRequest && (
                    <button
                      className="match-btn-reject match-btn-sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        onReject(trade, m);
                      }}
                    >
                      Reject
                    </button>
                  )}
                  <button
                    className="match-btn-accept match-btn-sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAccept(trade, m);
                    }}
                  >
                    Accept
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

