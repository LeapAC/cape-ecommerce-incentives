/**
 * What each payment option costs, with incentives embedded.
 *
 * Pure functions over a battery, a quantity, the lookup's incentive totals, and
 * an assumptions object. The real assumptions live server side in
 * `assumptions.ts`; tests pass their own, so every number here is checkable.
 *
 * Two kinds of incentive money, never blended:
 * - One-time (Leap's upfront plus install amounts). This is what a proposal
 *   embeds: a discount off the cash price, or a lower amount financed in the
 *   lease. It is capped at the system price.
 * - Ongoing, dollars per year. Never folded into a price. The customer gets it
 *   back each year, under every option, and it is shown on its own line.
 */

import type { BatteryKey } from "./batteries.ts"

export interface UnitPrice {
  /** Installed price of the first unit: hardware, gateway, labor, permit. */
  firstUnit: number
  /** Each unit after the first shares the gateway and crew visit. */
  additionalUnit: number
}

export interface LeaseAssumptions {
  termYears: number
  /** Yearly payment increase, as a fraction: 0 or 0.029. */
  annualEscalator: number
  /** The lessor's cost of money, as an annual fraction. */
  lessorRate: number
  /** Whether the lessor claims the commercial credit and prices it in. */
  includesLessorTaxCredit: boolean
  /** Fraction of the system price, for example 0.3. */
  lessorTaxCreditRate: number
}

export interface LoanAssumptions {
  /** Annual percentage rate, as a fraction. */
  apr: number
  termYears: number
}

export interface PricingAssumptions {
  installedPrice: Record<BatteryKey, UnitPrice>
  lease: LeaseAssumptions
  loan: LoanAssumptions
  /** Years of ongoing value to show next to the per-year figure. */
  ongoingHorizonYears: number
}

export interface PricingInput {
  battery: BatteryKey
  quantity: number
  /** Leap upfront plus install amounts, from the lookup. */
  oneTimeIncentives: number
  /** Leap ongoing amount, dollars per year, from the lookup. */
  ongoingPerYear: number
}

export interface CashOption {
  listPrice: number
  /** One-time incentives taken off the price. */
  discount: number
  netPrice: number
}

export interface LoanOption {
  apr: number
  termYears: number
  principal: number
  monthly: number
  /** Same loan on the full list price, for the struck-through comparison. */
  monthlyWithoutIncentives: number
}

export interface LeaseOption {
  termYears: number
  annualEscalator: number
  systemPrice: number
  incentivesApplied: number
  /** Zero when the assumption flag is off. */
  lessorTaxCredit: number
  includesLessorTaxCredit: boolean
  financed: number
  /** First-year monthly payment. */
  monthly: number
  /** The same lease with no rebates applied (the lessor credit still is). */
  monthlyWithoutIncentives: number
}

export interface ProposalPricing {
  listPrice: number
  oneTimeIncentives: number
  ongoingPerYear: number
  horizonYears: number
  /** Ongoing per year times the horizon, at today's rates. Never added to one-time money. */
  ongoingOverHorizon: number
  cash: CashOption
  loan: LoanOption
  lease: LeaseOption
}

const cents = (n: number) => Math.round(n * 100) / 100
const positive = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0)

export function systemPrice(price: UnitPrice, quantity: number): number {
  const q = Math.max(1, Math.floor(quantity))
  return price.firstUnit + price.additionalUnit * (q - 1)
}

/** Level monthly payment that repays `principal` over `months` at `annualRate`. */
export function amortizedMonthly(principal: number, annualRate: number, months: number): number {
  if (principal <= 0 || months <= 0) return 0
  const r = annualRate / 12
  if (r === 0) return cents(principal / months)
  return cents((principal * r) / (1 - (1 + r) ** -months))
}

/**
 * First-year monthly payment for a lease whose payment rises by `escalator`
 * once a year. Solves for the payment whose present value, at the lessor's
 * rate, equals the amount financed. With no escalator it equals the level
 * amortized payment.
 */
export function leaseMonthly(
  principal: number,
  annualRate: number,
  termYears: number,
  escalator: number,
): number {
  if (principal <= 0 || termYears <= 0) return 0
  const r = annualRate / 12
  let factor = 0
  for (let year = 0; year < termYears; year++) {
    const step = (1 + escalator) ** year
    for (let m = 1; m <= 12; m++) {
      const month = year * 12 + m
      factor += step / (1 + r) ** month
    }
  }
  return cents(principal / factor)
}

export function priceProposal(input: PricingInput, a: PricingAssumptions): ProposalPricing {
  const unit = a.installedPrice[input.battery]
  if (!unit) throw new Error(`No installed price for ${input.battery}`)

  const listPrice = systemPrice(unit, input.quantity)
  const oneTime = positive(input.oneTimeIncentives)
  const ongoing = positive(input.ongoingPerYear)
  const applied = cents(Math.min(oneTime, listPrice))

  const cash: CashOption = {
    listPrice,
    discount: applied,
    netPrice: cents(listPrice - applied),
  }

  const loanMonths = a.loan.termYears * 12
  const loan: LoanOption = {
    apr: a.loan.apr,
    termYears: a.loan.termYears,
    principal: cash.netPrice,
    monthly: amortizedMonthly(cash.netPrice, a.loan.apr, loanMonths),
    monthlyWithoutIncentives: amortizedMonthly(listPrice, a.loan.apr, loanMonths),
  }

  const credit = a.lease.includesLessorTaxCredit ? cents(listPrice * a.lease.lessorTaxCreditRate) : 0
  const financed = cents(Math.max(0, listPrice - applied - credit))
  const lease: LeaseOption = {
    termYears: a.lease.termYears,
    annualEscalator: a.lease.annualEscalator,
    systemPrice: listPrice,
    incentivesApplied: cents(Math.min(applied, Math.max(0, listPrice - credit))),
    lessorTaxCredit: credit,
    includesLessorTaxCredit: a.lease.includesLessorTaxCredit,
    financed,
    monthly: leaseMonthly(financed, a.lease.lessorRate, a.lease.termYears, a.lease.annualEscalator),
    monthlyWithoutIncentives: leaseMonthly(
      Math.max(0, listPrice - credit),
      a.lease.lessorRate,
      a.lease.termYears,
      a.lease.annualEscalator,
    ),
  }

  return {
    listPrice,
    oneTimeIncentives: oneTime,
    ongoingPerYear: ongoing,
    horizonYears: a.ongoingHorizonYears,
    ongoingOverHorizon: cents(ongoing * a.ongoingHorizonYears),
    cash,
    loan,
    lease,
  }
}
