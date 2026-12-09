import { NextResponse } from "next/server"
import { lookupIncentives } from "@/lib/leap/client"
import { PRICING } from "@/lib/proposal/assumptions"
import { handleReserve, type ReserveBody } from "@/lib/proposal/reserve"

/**
 * Creates (or upserts) the customer's Leap application for a proposal and
 * returns its Connect link. All rules live in lib/proposal/reserve.ts, where
 * they are unit tested; this file only wires the request to them.
 */
export const dynamic = "force-dynamic"
export const revalidate = 0

export async function POST(request: Request): Promise<NextResponse<ReserveBody>> {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    body = undefined
  }

  const result = await handleReserve(
    {
      origin: request.headers.get("origin"),
      host: request.headers.get("x-forwarded-host") ?? request.headers.get("host"),
      body,
    },
    { lookup: lookupIncentives, installedPrice: PRICING.installedPrice, log: (m) => console.error(m) },
  )

  return NextResponse.json(result.body, {
    status: result.status,
    headers: { "Cache-Control": "no-store" },
  })
}
