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
import { getBattery } from "./batteries.ts"
import { decodeProposal, proposalReference, PROPOSAL_VALID_DAYS, type Proposal } from "./token.ts"
import { isExpired, isFutureDated, todayUtc } from "./timeline.ts"
import type { CustomerDeviceRef, EligibilityRequest, EligibilityResult } from "../leap/types.ts"

/** `cape-proposal-` plus the 14-character id from token.ts. */
export const PROPOSAL_REFERENCE = /^cape-proposal-[0-9a-z]{14}$/

export function isProposalReference(value: unknown): value is string {
  return typeof value === "string" && PROPOSAL_REFERENCE.test(value)
}

/** One device entry per battery unit, or the totals come back for one unit. */
export function proposalDevices(p: Proposal): CustomerDeviceRef[] {
  const battery = getBattery(p.battery)
  if (!battery) return []
  return Array.from({ length: p.quantity }, (_, i) => ({
    device_id: battery.leapDeviceId,
    partner_device_reference: `${battery.key}-${i + 1}`,
  }))
}

/**
 * The lookup body for a proposal. `createApplication` is false for the page
 * render and true only for the reserve route.
 */
export function buildLookupRequest(
  p: Proposal,
  options: { referenceId: string; createApplication: boolean },
): EligibilityRequest {
  return {
    reference_id: options.referenceId,
    address: toLeapAddress({ kind: "address", ...p.address }),
    customer_devices: proposalDevices(p),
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
    return fail(400, "Malformed request body.")
  }

  const proposal = decodeProposal((body as { token?: unknown }).token)
  if (!proposal) {
    return fail(400, "This proposal link is not valid.")
  }

  const today = (deps.today ?? todayUtc)()
  if (isFutureDated(proposal.createdOn, today)) {
    return fail(400, "This proposal link is not valid.")
  }

  // An expired proposal's prices and dates no longer hold, so it reserves nothing.
  if (isExpired(proposal.createdOn, today, PROPOSAL_VALID_DAYS)) {
    return fail(410, "This proposal has expired. Ask your installer for a new one.")
  }

  const referenceId = proposalReference(proposal)
  if (!isProposalReference(referenceId)) {
    // Unreachable unless token.ts changes its id format. Never send it.
    return fail(500, "Could not reserve incentives right now.")
  }

  const request = buildLookupRequest(proposal, { referenceId, createApplication: true })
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
      return fail(422, "No utility programs serve this address, so there is nothing to reserve.")
    }
    if (status === 429) return fail(429, "Too many requests just now. Try again shortly.", true)
    if (status !== null && status >= 400 && status < 500) {
      return fail(422, "We could not reserve incentives for this proposal.")
    }
    return fail(502, "Could not reach the incentives service. Try again.", true)
  }

  const connectUrl = typeof result.connect_url === "string" ? result.connect_url : ""
  if (!/^https:\/\//.test(connectUrl)) {
    // Leap omits connect_url when nothing at this address is eligible.
    return fail(422, "No incentives are available to reserve for this system at this address.")
  }

  return { status: 200, body: { ok: true, connectUrl, referenceId } }
}
