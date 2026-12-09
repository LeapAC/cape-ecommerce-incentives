import "server-only"

import type { PricingAssumptions } from "./pricing"
import type { TimelineStepSpec } from "./timeline"

/**
 * Every price, rate, and duration a proposal uses.
 *
 * Server only, on purpose: an installer's pricing is not something to ship in a
 * browser bundle or let a viewer edit. The page renders computed numbers and a
 * plain-language footnote of these values; it never exposes this object.
 *
 * These are demo assumptions for a fictional installer, chosen to sit inside
 * realistic 2026 US ranges. None of them comes from Leap.
 */

export const PRICING: PricingAssumptions = {
  // Demo assumption: 2026 US installed prices including hardware, gateway or
  // controller, labor, and permit, inside the $1,000 to $1,400 per kWh band.
  // Extra units share the gateway and crew visit, so they cost less.
  installedPrice: {
    // 13.5 kWh: $15,900 is about $1,178 per kWh.
    "powerwall-3": { firstUnit: 15_900, additionalUnit: 11_900 },
    // 5 kWh: $6,900 is $1,380 per kWh, including the IQ System Controller.
    "iq-battery-5p": { firstUnit: 6_900, additionalUnit: 5_200 },
    // 15 kWh: $17,400 is $1,160 per kWh, including the aGate.
    "apower-2": { firstUnit: 17_400, additionalUnit: 13_200 },
  },

  lease: {
    // Demo assumption: a common residential third-party-ownership term.
    termYears: 25,
    // Demo assumption: a flat payment. 0.029 is the other common market choice;
    // pricing.ts handles either.
    annualEscalator: 0,
    // Demo assumption: the lessor's cost of capital.
    lessorRate: 0.085,
    // ASSUMPTION TO CONFIRM. The federal 25D homeowner credit ended for
    // expenditures after 2025-12-31, so cash and loan buyers get no credit.
    // A third-party-owned (leased) battery may still carry the commercial
    // credit for the lessor, who prices it into the lease. Flip this to false
    // if that does not hold for the lessor in question.
    includesLessorTaxCredit: true,
    lessorTaxCreditRate: 0.3,
  },

  loan: {
    // Demo assumption: a typical 2026 home-energy loan.
    apr: 0.0799,
    termYears: 15,
  },

  // Sean's ruling: storage sellers price ongoing value over several years, so
  // the page shows five years of per-year payments at today's rates, next to
  // (never merged into) the per-year figure.
  ongoingHorizonYears: 5,
}

/** A proposal is good for this many calendar days from the day it is written. */
export const PROPOSAL_VALID_DAYS = 30

/**
 * Installation steps, in business days. Demo assumptions drawn from typical
 * residential storage projects; permit and interconnection run in parallel.
 */
export const TIMELINE: readonly TimelineStepSpec[] = [
  {
    key: "site-survey",
    title: "Site survey",
    detail: "A cape technician checks your electrical panel, wall space, and Wi-Fi.",
    businessDays: 5,
    after: [],
  },
  {
    key: "design-permit",
    title: "Design and permit",
    detail: "We draw the system and file for your town's building permit.",
    businessDays: 15,
    after: ["site-survey"],
  },
  {
    key: "interconnection",
    title: "Utility interconnection approval",
    detail: "We apply to {utility} to connect the battery to the grid. This runs alongside the permit.",
    businessDays: 20,
    after: ["site-survey"],
  },
  {
    key: "install",
    title: "Install day",
    detail: "One day on site. The crew mounts the battery and wires the backup gateway.",
    businessDays: 5,
    after: ["design-permit", "interconnection"],
  },
  {
    key: "inspection",
    title: "Inspection",
    detail: "Your town's inspector signs off on the work.",
    businessDays: 7,
    after: ["install"],
  },
  {
    key: "pto",
    title: "Utility approval to turn on",
    detail: "{utility} gives permission to operate, and the battery starts running connected to the grid.",
    businessDays: 10,
    after: ["inspection"],
  },
  {
    key: "enrollment",
    title: "Incentive enrollment",
    detail: "Leap enrolls the battery in each program as soon as the utility approves it.",
    businessDays: 3,
    after: ["pto"],
  },
  {
    key: "first-payment",
    title: "First incentive payment",
    detail: "Programs pay out after enrollment. Yearly payments follow for each year you stay enrolled.",
    businessDays: 30,
    after: ["enrollment"],
  },
]

/**
 * Demo assumption: the average draw of a home's essentials during an outage
 * (refrigerator, lights, Wi-Fi, a few outlets), used for the backup estimate.
 */
export const ESSENTIALS_LOAD_KW = 1.5
