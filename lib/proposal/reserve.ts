/**
 * "Reserve your incentives": the one place a proposal writes to Leap.
 *
 * A reserve call sends `create_application: true`, which creates a real
 * application in production and returns the customer's Connect link. So it is
 * held to the same rules as checkout's Place order (see checkout-guard.ts):
 *
 * - Same origin only. This is not authentication, it stops stray and
 *   cross-site requests. A browser always sends Origin on a fetch POST.
 * - A full street address only, never a ZIP centroid. The proposal token
 *   cannot decode without one.
 * - A stable reference derived from the proposal, so a second click upserts
 *   the same application rather than creating another.
 *
 * The Leap client is injected, so this module stays pure: the route passes the
 * real server-only client, and tests pass a stub.
 */

import { isSameOrigin } from "../incentives/checkout-guard.ts"
import { toLeapAddress } from "../incentives/location.ts"
import { getBattery, type BatteryKey } from "./batteries.ts"
import type { UnitPrice } from "./pricing.ts"
import { decodeProposal, proposalReference, PROPOSAL_VALID_DAYS, type Proposal } from "./token.ts"
import { isExpired, isFutureDated, todayUtc } from "./timeline.ts"
import type { CustomerDeviceRef, EligibilityRequest, EligibilityResult } from "../leap/types.ts"

/** `cape-proposal-` plus the 14-character id from token.ts. */
export const PROPOSAL_REFERENCE = /^cape-proposal-[0-9a-z]{14}$/

export function isProposalReference(value: unknown): value is string {
  return typeof value === "string" && PROPOSAL_REFERENCE.test(value)
}

/** Requirement keys Leap reads for cost-based amounts. */
export const PURCHASE_PRICE_KEY = "customer_device.purchase_price"
export const INSTALLATION_COST_KEY = "customer_device.installation_cost"

/**
 * One device entry per battery unit, or the totals come back for one unit.
 *
 * With a unit price, each entry carries its installed price, so programs that
 * pay a share of cost compute from the proposal's price instead of $0 or a
 * catalog guess. Unit 1 carries the first-unit price and later units the
 * additional-unit price, so the entries sum to the system price.
 *
 * The installed price already includes labor and permit, so each entry also
 * sends an installation cost of 0. Without it, Leap adds its regional
 * installation estimate on top and counts the labor twice.
 */
export function proposalDevices(p: Proposal, unitPrice?: UnitPrice): CustomerDeviceRef[] {
  const battery = getBattery(p.battery)
  if (!battery) return []
  return Array.from({ length: p.quantity }, (_, i) => {
    const device: CustomerDeviceRef = {
      device_id: battery.leapDeviceId,
      partner_device_reference: `${battery.key}-${i + 1}`,
    }
    const price = unitPrice ? (i === 0 ? unitPrice.firstUnit : unitPrice.additionalUnit) : null
    if (price !== null && Number.isFinite(price) && price >= 0) {
      device.details = { [PURCHASE_PRICE_KEY]: String(price), [INSTALLATION_COST_KEY]: "0" }
    }
    return device
  })
}

/**
 * The lookup body for a proposal. `createApplication` is false for the page
 * render and true only for the reserve route. Both pass the same `unitPrice`,
 * so the reserved application prices exactly as the page showed.
 */
export function buildLookupRequest(
  p: Proposal,
  options: { referenceId: string; createApplication: boolean; unitPrice?: UnitPrice },
): EligibilityRequest {
  return {
    reference_id: options.referenceId,
    address: toLeapAddress({ kind: "address", ...p.address }),
    customer_devices: proposalDevices(p, options.unitPrice),
    customer_classification: "RESIDENTIAL",
    create_application: options.createApplication,
  }
}

export type ReserveBody =
  | { ok: true; connectUrl: string; referenceId: string }
  | { ok: false; error: { message: string; retryable: boolean } }

export interface ReserveResult {
  status: number
  body: ReserveBody
}

export interface ReserveInput {
  origin: string | null
  /** Forwarded host where a proxy sets one, else the Host header. */
  host: string | null
  body: unknown
}

export interface ReserveDeps {
  lookup: (request: EligibilityRequest) => Promise<EligibilityResult>
  /** Installed price per unit, from the server-only assumptions. */
  installedPrice: Record<BatteryKey, UnitPrice>
  log?: (message: string) => void
  /** YYYY-MM-DD. Injected so tests can move the clock. */
  today?: () => string
}

function fail(status: number, message: string, retryable = false): ReserveResult {
  return { status, body: { ok: false, error: { message, retryable } } }
}

/** Read `status` off a thrown LeapApiError without importing the server-only client. */
function statusOf(err: unknown): number | null {
  const s = (err as { status?: unknown } | null)?.status
  return typeof s === "number" ? s : null
}

export async function handleReserve(input: ReserveInput, deps: ReserveDeps): Promise<ReserveResult> {
  if (!isSameOrigin(input.origin, input.host)) {
    return fail(403, "Incentives can only be reserved from this proposal page.")
  }

  const body = input.body
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return fail(400, "The request was not valid.")
  }

  const proposal = decodeProposal((body as { token?: unknown }).token)
  if (!proposal) {
    return fail(400, "This proposal link is not valid.")
  }

  const today = (deps.today ?? todayUtc)()
  if (isFutureDated(proposal.createdOn, today)) {
    return fail(400, "This proposal’s date is not valid.")
  }

  // An expired proposal's prices and dates no longer hold, so it reserves nothing.
  if (isExpired(proposal.createdOn, today, PROPOSAL_VALID_DAYS)) {
    return fail(410, "This proposal has expired. Ask us for an updated one.")
  }

  const referenceId = proposalReference(proposal)
  if (!isProposalReference(referenceId)) {
    // Unreachable unless token.ts changes its id format. Never send it.
    return fail(500, "We couldn’t reserve incentives. Try again later.")
  }

  // Without a price the reserved application would price differently from the page.
  const unitPrice = deps.installedPrice[proposal.battery]
  if (!unitPrice || !Number.isFinite(unitPrice.firstUnit) || !Number.isFinite(unitPrice.additionalUnit)) {
    deps.log?.(`[proposal] reserve has no installed price battery=${proposal.battery} ref=${referenceId}`)
    return fail(500, "We couldn’t price this proposal. Contact us for an updated one.")
  }

  const request = buildLookupRequest(proposal, { referenceId, createApplication: true, unitPrice })
  if (request.customer_devices.length === 0 || !("address_line_1" in request.address)) {
    return fail(400, "A proposal needs a battery and a full street address.")
  }

  let result: EligibilityResult
  try {
    result = await deps.lookup(request)
  } catch (err) {
    const status = statusOf(err)
    const code = (err as { code?: unknown } | null)?.code
    deps.log?.(`[proposal] reserve failed status=${status ?? "none"} code=${String(code ?? "none")} ref=${referenceId}`)
    if (status === 404) {
      return fail(422, "No incentive programs cover this address.")
    }
    if (status === 429) return fail(429, "Too many requests. Wait a minute and try again.", true)
    if (status !== null && status >= 400 && status < 500) {
      return fail(422, "We could not reserve incentives for this proposal.")
    }
    return fail(502, "We couldn’t reach Leap. Try again.", true)
  }

  const connectUrl = typeof result.connect_url === "string" ? result.connect_url : ""
  if (!/^https:\/\//.test(connectUrl)) {
    // Leap omits connect_url when nothing at this address is eligible.
    return fail(422, "No incentives are available for this battery at this address.")
  }

  return { status: 200, body: { ok: true, connectUrl, referenceId } }
}
