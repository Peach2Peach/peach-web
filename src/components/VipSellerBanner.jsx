// ─── VIP SELLER BANNER ──────────────────────────────────────────────────────
// Shown when requesting a trade on a VIP Seller's sell offer: its escrow is
// single-sig, only the seller controls it.
// Mirrors the mobile app's blue info banner + popup (copy is verbatim).
// ─────────────────────────────────────────────────────────────────────────────
import { useState } from "react";
import InfoPopup from "./InfoPopup.jsx";

const INFO_BLUE = "#1FA3E8";

const BANNER_CSS = `
  .vsb-banner{display:flex;align-items:center;gap:12px;width:100%;text-align:left;
    border:none;border-radius:14px;padding:12px 16px;cursor:pointer;
    background:#DFF1FC;color:#1D7BAF;font-family:var(--font);
    font-weight:600;font-size:.85rem;line-height:1.45;
    transition:filter .15s,box-shadow .15s}
  .vsb-banner:hover{filter:brightness(.97);box-shadow:0 2px 12px rgba(31,163,232,.22)}
  .vsb-banner:focus-visible{outline:2px solid ${INFO_BLUE};outline-offset:2px}
  .vsb-banner-ico{flex-shrink:0;display:inline-flex;align-items:center;
    justify-content:center;width:20px;height:20px;border-radius:50%;
    border:1.5px solid currentColor;font-size:.72rem;font-weight:800;line-height:1}
  [data-theme="dark"] .vsb-banner{background:#1C2C36;color:#7FC5EA}
`;

function VipSellerInfoPopup({ onClose }) {
  return (
    <InfoPopup title="VIP seller" onClose={onClose}>
      <p className="ip-text">
        You are about to trade with a VIP Seller, one of the most trusted sellers at Peach!
      </p>
      <p className="ip-text">
        VIP Sellers have a long reputation at Peach and had to meet a very demanding set of
        criteria to get this status.
      </p>
      <p className="ip-text">
        Because of that trust, their trades use a simpler, single-sig
        escrow: <strong>only the seller controls the escrowed BTC</strong>. This means Peach
        can't release the BTC to you: you rely on the seller to release it once they receive
        your payment.
      </p>
      <p className="ip-text">
        If something goes wrong, Peach is here to help: we mediate the dispute and, in ultimate
        cases, provide full support if the seller is acting wrongfully.
      </p>
      <p className="ip-text">Any questions? Contact us directly!</p>
    </InfoPopup>
  );
}

// Self-contained: renders the clickable banner and owns its popup state, so
// call sites only need to drop it in where the notice belongs.
export default function VipSellerBanner({ style }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <style>{BANNER_CSS}</style>
      <button type="button" className="vsb-banner" style={style} onClick={() => setOpen(true)}>
        <span className="vsb-banner-ico" aria-hidden="true">i</span>
        <span>This is a VIP Seller! Read the conditions</span>
      </button>
      {open && <VipSellerInfoPopup onClose={() => setOpen(false)} />}
    </>
  );
}
