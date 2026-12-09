import "server-only"

import { LeapApiError, lookupIncentives } from "@/lib/leap/client"
import { emptyView, toIncentiveView, type IncentiveView } from "@/lib/incentives/model"
import { PRICING } from "./assumptions"
import { buildLookupRequest } from "./reserve"
import type { Proposal } from "./token"

export interface ProposalIncentives {
  view: IncentiveView
  /** True when Leap could not be reached; the page says so instead of showing $0. */
  failed: boolean
}

const NO_TERRITORY =
  "We couldn’t find a utility for this address, so we couldn’t check incentives."
const BAD_ADDRESS =
  "We couldn’t find this address. Check the street number and city."
const BAD_REQUEST =
  "We couldn’t check incentives for this address. Check the address and try again."

/**
 * The page-render lookup. Always `create_application: false` with a throwaway
 * reference, exactly like the storefront's preview lookups: rendering or
 * refreshing a proposal never writes anything to Leap. Only the reserve route
 * creates an application.
 */
export async function lookupProposal(p: Proposal): Promise<ProposalIncentives> {
  const referenceId = `cape-preview-${crypto.randomUUID()}`
  try {
    const result = await lookupIncentives(
      buildLookupRequest(p, {
        referenceId,
        createApplication: false,
        unitPrice: PRICING.installedPrice[p.battery],
      }),
    )
    return { view: toIncentiveView(result), failed: false }
  } catch (err) {
    if (err instanceof LeapApiError) {
      if (err.status === 404) return { view: emptyView(referenceId, NO_TERRITORY), failed: false }
      if (err.status === 422 && /geocod/i.test(err.code + err.message)) {
        return { view: emptyView(referenceId, BAD_ADDRESS), failed: false }
      }
      console.error(
        `[proposal] lookup failed status=${err.status} code=${err.code} ref=${referenceId}: ${err.message}`,
      )
      // Any other 400 or 422 is about this request, so reloading cannot fix it.
      if (err.status === 400 || err.status === 422) {
        return { view: emptyView(referenceId, BAD_REQUEST), failed: false }
      }
    } else {
      console.error("[proposal] unexpected lookup failure", err)
    }
    return { view: emptyView(referenceId), failed: true }
  }
}
