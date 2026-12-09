import { test } from "node:test"
import assert from "node:assert/strict"
import {
  amortizedMonthly,
  leaseMonthly,
  priceProposal,
  systemPrice,
  type PricingAssumptions,
} from "../lib/proposal/pricing.ts"

const A: PricingAssumptions = {
  installedPrice: {
    "powerwall-3": { firstUnit: 10_000, additionalUnit: 8_000 },
    "iq-battery-5p": { firstUnit: 6_000, additionalUnit: 4_000 },
    "apower-2": { firstUnit: 12_000, additionalUnit: 9_000 },
  },
  lease: {
    termYears: 25,
    annualEscalator: 0,
    lessorRate: 0.085,
    includesLessorTaxCredit: true,
    lessorTaxCreditRate: 0.3,
  },
  loan: { apr: 0.0799, termYears: 15 },
  ongoingHorizonYears: 5,
}

test("system price charges the first unit once and each extra unit less", () => {
  assert.equal(systemPrice({ firstUnit: 10_000, additionalUnit: 8_000 }, 1), 10_000)
  assert.equal(systemPrice({ firstUnit: 10_000, additionalUnit: 8_000 }, 3), 26_000)
})

test("amortized payment matches the textbook figure", () => {
  // $10,000 at 6% for 12 months is $860.66.
  assert.equal(amortizedMonthly(10_000, 0.06, 12), 860.66)
  assert.equal(amortizedMonthly(1_200, 0, 12), 100)
  assert.equal(amortizedMonthly(0, 0.08, 180), 0)
  assert.equal(amortizedMonthly(-5, 0.08, 180), 0)
})

test("a flat lease equals the level amortized payment", () => {
  assert.equal(leaseMonthly(10_000, 0.085, 25, 0), amortizedMonthly(10_000, 0.085, 300))
})

test("an escalating lease starts lower and its payments repay the amount financed", () => {
  const principal = 10_000
  const flat = leaseMonthly(principal, 0.085, 25, 0)
  const first = leaseMonthly(principal, 0.085, 25, 0.029)
  assert.ok(first < flat, `${first} should be below ${flat}`)

  let pv = 0
  const r = 0.085 / 12
  for (let year = 0; year < 25; year++) {
    for (let m = 1; m <= 12; m++) pv += (first * 1.029 ** year) / (1 + r) ** (year * 12 + m)
  }
  assert.ok(Math.abs(pv - principal) < 5, `present value ${pv}`)
})

test("cash and loan take one-time incentives off the price, with no tax credit", () => {
  const p = priceProposal({ battery: "powerwall-3", quantity: 2, oneTimeIncentives: 2_000, ongoingPerYear: 500 }, A)
  assert.equal(p.listPrice, 18_000)
  assert.equal(p.cash.discount, 2_000)
  assert.equal(p.cash.netPrice, 16_000)
  assert.equal(p.loan.principal, 16_000)
  assert.equal(p.loan.monthly, amortizedMonthly(16_000, 0.0799, 180))
  assert.equal(p.loan.monthlyWithoutIncentives, amortizedMonthly(18_000, 0.0799, 180))
  assert.ok(p.loan.monthly < p.loan.monthlyWithoutIncentives)
})

test("the lease embeds rebates and the lessor credit into the amount financed", () => {
  const p = priceProposal({ battery: "powerwall-3", quantity: 2, oneTimeIncentives: 2_000, ongoingPerYear: 500 }, A)
  assert.equal(p.lease.lessorTaxCredit, 5_400)
  assert.equal(p.lease.incentivesApplied, 2_000)
  assert.equal(p.lease.financed, 10_600)
  assert.equal(p.lease.monthly, leaseMonthly(10_600, 0.085, 25, 0))
  // Without rebates the lessor credit still applies.
  assert.equal(p.lease.monthlyWithoutIncentives, leaseMonthly(12_600, 0.085, 25, 0))
})

test("the lessor credit flag turns the credit off", () => {
  const off = { ...A, lease: { ...A.lease, includesLessorTaxCredit: false } }
  const p = priceProposal({ battery: "powerwall-3", quantity: 1, oneTimeIncentives: 1_000, ongoingPerYear: 0 }, off)
  assert.equal(p.lease.lessorTaxCredit, 0)
  assert.equal(p.lease.includesLessorTaxCredit, false)
  assert.equal(p.lease.financed, 9_000)
})

test("ongoing money never changes a price and is shown over the horizon on its own", () => {
  const low = priceProposal({ battery: "apower-2", quantity: 1, oneTimeIncentives: 1_000, ongoingPerYear: 0 }, A)
  const high = priceProposal({ battery: "apower-2", quantity: 1, oneTimeIncentives: 1_000, ongoingPerYear: 646.1 }, A)
  assert.deepEqual(high.cash, low.cash)
  assert.deepEqual(high.loan, low.loan)
  assert.deepEqual(high.lease, low.lease)
  assert.equal(high.ongoingPerYear, 646.1)
  assert.equal(high.ongoingOverHorizon, 3_230.5)
  assert.equal(high.horizonYears, 5)
})

test("incentives larger than the price are capped, never negative", () => {
  const p = priceProposal({ battery: "iq-battery-5p", quantity: 1, oneTimeIncentives: 50_000, ongoingPerYear: 0 }, A)
  assert.equal(p.cash.discount, 6_000)
  assert.equal(p.cash.netPrice, 0)
  assert.equal(p.loan.monthly, 0)
  assert.equal(p.lease.financed, 0)
  assert.equal(p.lease.monthly, 0)
  assert.equal(p.lease.incentivesApplied, 6_000 - 1_800)
})

test("missing or junk incentive amounts count as zero", () => {
  const p = priceProposal({ battery: "powerwall-3", quantity: 1, oneTimeIncentives: Number.NaN, ongoingPerYear: -10 }, A)
  assert.equal(p.cash.discount, 0)
  assert.equal(p.ongoingPerYear, 0)
  assert.equal(p.ongoingOverHorizon, 0)
})
