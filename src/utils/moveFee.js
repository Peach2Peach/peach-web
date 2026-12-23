/**
 * Non-VIP Sell Offers (escrowVersion 5) are funded with a move fee on top of
 * their amount: the network fee of moving the coins into the trade's escrow
 * when a trade starts. Mirrors peach-app/src/utils/offer/moveFee.ts and
 * src/views/fundEscrow/helpers/getFundingAmount.ts.
 */

/** the server's MAX_MOVE_FEE_RATE, sat/vB. Keep it equal */
const MAX_MOVE_FEE_RATE = 10;
/** the server's MOVE_TX_VSIZE: a 1-input 1-output key path spend, vB. Keep it equal */
const MOVE_TX_VSIZE = 111;
/** the highest move fee a non-VIP Sell Offer can have. We never ask to fund more */
export const MAX_MOVE_FEE = MAX_MOVE_FEE_RATE * MOVE_TX_VSIZE;

/** the move fee of a Sell Offer as we accept it: 0 for any offer but a non-VIP one, never above MAX_MOVE_FEE */
export const getAcceptedMoveFee = (moveFee) =>
  typeof moveFee === "number" && Number.isInteger(moveFee) && moveFee > 0
    ? Math.min(moveFee, MAX_MOVE_FEE)
    : 0;

/** the exact sats to fund a Sell Offer's escrow with: its amount, plus the move fee of a non-VIP Sell Offer */
export const getSellOfferFundingAmount = ({ amount, moveFee }) =>
  Number(amount || 0) + getAcceptedMoveFee(moveFee);

/**
 * The amount a Sell Offer is sold for if the seller continues with what they
 * funded: all of it, less the move fee of a non-VIP Sell Offer, as the server does.
 * @param {number} fundedSats
 * @param {number} [moveFee]
 */
export const getSellOfferAmountFromFunding = (fundedSats, moveFee) =>
  Math.max(0, Number(fundedSats || 0) - getAcceptedMoveFee(moveFee));

/** sent as `version` with POST /v1/offer (sell): this app handles non-VIP Sell Offers */
export const SELL_OFFER_APP_VERSION = 2;

/**
 * What to fund a just created Sell Offer with, from the server's offer.
 * @param {number} amount - the amount we asked for
 * @param {{ moveFee?: number }} [offer] - POST /v1/offer response
 * @returns {{ fundingAmount: number, moveFee: number }}
 */
export const getNewSellOfferFunding = (amount, offer) => ({
  fundingAmount: getSellOfferFundingAmount({ amount, moveFee: offer?.moveFee }),
  moveFee: getAcceptedMoveFee(offer?.moveFee),
});
