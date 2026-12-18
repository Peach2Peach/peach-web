import { describe, it, expect } from "vitest";
import {
  getAcceptedMoveFee,
  getNewSellOfferFunding,
  getSellOfferAmountFromFunding,
  getSellOfferFundingAmount,
  MAX_MOVE_FEE,
} from "./moveFee.js";

describe("move fee of non-VIP Sell Offers", () => {
  it("accepts a positive whole move fee, capped at 10 sat/vB × 111 vB", () => {
    expect(MAX_MOVE_FEE).toBe(1110);
    expect(getAcceptedMoveFee(111)).toBe(111);
    expect(getAcceptedMoveFee(5000)).toBe(1110);
    for (const bad of [undefined, null, 0, -5, 1.5, "111"]) expect(getAcceptedMoveFee(bad)).toBe(0);
  });
  it("funds the amount plus the move fee", () => {
    expect(getSellOfferFundingAmount({ amount: 30000, moveFee: 111 })).toBe(30111);
    expect(getSellOfferFundingAmount({ amount: 30000 })).toBe(30000);
    expect(getNewSellOfferFunding(30000, { moveFee: 222 })).toEqual({ fundingAmount: 30222, moveFee: 222 });
    expect(getNewSellOfferFunding(30000, { escrowVersion: 2 })).toEqual({ fundingAmount: 30000, moveFee: 0 });
  });
  it("sells what was funded less the move fee, as the server does", () => {
    expect(getSellOfferAmountFromFunding(40000, 111)).toBe(39889);
    expect(getSellOfferAmountFromFunding(40000)).toBe(40000);
    expect(getSellOfferAmountFromFunding(100, 111)).toBe(0);
  });
});
