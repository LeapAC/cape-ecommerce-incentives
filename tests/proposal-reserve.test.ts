import { test } from "node:test"
import assert from "node:assert/strict"
import {
  buildLookupRequest,
  handleReserve,
  INSTALLATION_COST_KEY,
  PURCHASE_PRICE_KEY,
  type ReserveDeps,
} from "../lib/proposal/reserve.ts"
import type { PricingAssumptions } from "../lib/proposal/pricing.ts"
import { encodeProposal, proposalReference, type Proposal } from "../lib/proposal/token.ts"
import type { EligibilityRequest, EligibilityResult } from "../lib/leap/types.ts"

const PROPOSAL: Proposal = {
  customerName: "Jordan Alvarez",
  address: {
    address_line_1: "240 Farmington Ave",
    address_line_2: "Unit 2",
    city: "Hartford",
    state: "CT",
    zip_code: "06105",
    country_code: "US",
  },
  battery: "powerwall-3",
  quantity: 2,
  createdOn: "2026-12-09",
}
const TOKEN = encodeProposal(PROPOSAL)
const SAME = { origin: "https://cape.example", host: "cape.example" }
const PW3 = "ff621adc-54f8-4476-9e38-3455d503f06d"
const PRICES: PricingAssumptions["installedPrice"] = {
  "powerwall-3": { firstUnit: 15_900, additionalUnit: 11_900 },
  "iq-battery-5p": { firstUnit: 6_900, additionalUnit: 5_200 },
  "apower-2": { firstUnit: 17_400, additionalUnit: 13_200 },
}

function stub(result: Partial<EligibilityResult> | Error, today = "2026-12-10") {
  const calls: EligibilityRequest[] = []
  const deps: ReserveDeps = {
    lookup: async (req) => {
      calls.push(req)
      if (result instanceof Error) throw result
      return { reference_id: req.reference_id, ...result } as EligibilityResult
    },
    installedPrice: PRICES,
    log: () => {},
    today: () => today,
  }
  return { calls, deps }
}

const OK_RESULT = { connect_url: "https://connect.leap.energy/cape/refId/abc" }

test("a same-origin reserve sends create_application true with the proposal's stable reference", async () => {
  const { calls, deps } = stub(OK_RESULT)
  const res = await handleReserve({ ...SAME, body: { token: TOKEN } }, deps)

  assert.equal(res.status, 200)
  assert.deepEqual(res.body, {
    ok: true,
    connectUrl: OK_RESULT.connect_url,
    referenceId: proposalReference(PROPOSAL),
  })
  assert.equal(calls.length, 1)
  const req = calls[0]
  assert.equal(req.create_application, true)
  assert.equal(req.reference_id, proposalReference(PROPOSAL))
  assert.match(req.reference_id, /^[A-Za-z0-9_-]+$/)
  assert.equal(req.customer_classification, "RESIDENTIAL")
  assert.deepEqual(req.address, {
    address_line_1: "240 Farmington Ave",
    address_line_2: "Unit 2",
    city: "Hartford",
    state: "CT",
    zip_code: "06105",
    country_code: "US",
  })
  assert.deepEqual(req.customer_devices, [
    {
      device_id: PW3,
      partner_device_reference: "powerwall-3-1",
      details: { [PURCHASE_PRICE_KEY]: "15900", [INSTALLATION_COST_KEY]: "0" },
    },
    {
      device_id: PW3,
      partner_device_reference: "powerwall-3-2",
      details: { [PURCHASE_PRICE_KEY]: "11900", [INSTALLATION_COST_KEY]: "0" },
    },
  ])
})

test("each unit carries its installed price so cost-based programs do not compute $0", () => {
  const req = buildLookupRequest(PROPOSAL, {
    referenceId: "cape-preview-x",
    createApplication: false,
    unitPrice: PRICES["powerwall-3"],
  })
  assert.equal(PURCHASE_PRICE_KEY, "customer_device.purchase_price")
  assert.equal(INSTALLATION_COST_KEY, "customer_device.installation_cost")
  const prices = req.customer_devices.map((d) => Number(d.details?.[PURCHASE_PRICE_KEY]))
  // Unit 1 at the first-unit price, the rest at the additional-unit price: the system price.
  assert.deepEqual(prices, [15_900, 11_900])
  // The installed price includes labor, so no unit adds an installation cost on top.
  for (const d of req.customer_devices) assert.equal(d.details?.[INSTALLATION_COST_KEY], "0")
  // Leap's details values are strings.
  for (const d of req.customer_devices) {
    for (const v of Object.values(d.details ?? {})) assert.equal(typeof v, "string")
  }
})

test("a reserve with no installed price for the battery sends nothing", async () => {
  const { calls, deps } = stub(OK_RESULT)
  const res = await handleReserve(
    { ...SAME, body: { token: TOKEN } },
    { ...deps, installedPrice: { ...PRICES, "powerwall-3": undefined } as unknown as typeof PRICES },
  )
  assert.equal(res.status, 500)
  assert.match(res.body.ok === false ? res.body.error.message : "", /price/)
  assert.equal(calls.length, 0)
})

test("without a unit price the devices carry no details", () => {
  const req = buildLookupRequest(PROPOSAL, { referenceId: "cape-preview-x", createApplication: false })
  for (const d of req.customer_devices) assert.equal(d.details, undefined)
})

test("one unit sends only the first-unit price", () => {
  const req = buildLookupRequest(
    { ...PROPOSAL, battery: "iq-battery-5p", quantity: 1 },
    { referenceId: "cape-preview-x", createApplication: false, unitPrice: PRICES["iq-battery-5p"] },
  )
  assert.equal(req.customer_devices.length, 1)
  assert.equal(req.customer_devices[0].details?.[PURCHASE_PRICE_KEY], "6900")
})

test("a repeated click sends the same reference, so Leap upserts one application", async () => {
  const { calls, deps } = stub(OK_RESULT)
  await handleReserve({ ...SAME, body: { token: TOKEN } }, deps)
  await handleReserve({ ...SAME, body: { token: TOKEN } }, deps)
  assert.equal(calls[0].reference_id, calls[1].reference_id)
})

test("cross-site, missing, and malformed origins never reach Leap", async () => {
  for (const [origin, host] of [
    ["https://evil.example", "cape.example"],
    [null, "cape.example"],
    ["https://cape.example", null],
    ["not a url", "cape.example"],
    ["https://cape.example.evil.example", "cape.example"],
  ] as const) {
    const { calls, deps } = stub(OK_RESULT)
    const res = await handleReserve({ origin, host, body: { token: TOKEN } }, deps)
    assert.equal(res.status, 403, `${origin} / ${host}`)
    assert.equal(calls.length, 0)
  }
})

test("bad bodies and bad tokens never reach Leap", async () => {
  const zipOnly = Buffer.from(
    JSON.stringify({ v: 1, n: "J", a: ["", "", "", "", "06105"], b: "powerwall-3", q: 1, d: "2026-12-09" }),
  ).toString("base64url")
  for (const body of [undefined, null, "token", [TOKEN], {}, { token: 42 }, { token: "garbage" }, { token: zipOnly }]) {
    const { calls, deps } = stub(OK_RESULT)
    const res = await handleReserve({ ...SAME, body }, deps)
    assert.equal(res.status, 400, JSON.stringify(body))
    assert.equal(res.body.ok, false)
    assert.equal(calls.length, 0)
  }
})

test("an expired proposal never reaches Leap", async () => {
  // Created 2026-12-09 and good for 30 days: 2027-01-08 is the last valid day.
  const onLastDay = stub(OK_RESULT, "2027-01-08")
  assert.equal((await handleReserve({ ...SAME, body: { token: TOKEN } }, onLastDay.deps)).status, 200)

  const dayAfter = stub(OK_RESULT, "2027-01-09")
  const res = await handleReserve({ ...SAME, body: { token: TOKEN } }, dayAfter.deps)
  assert.equal(res.status, 410)
  assert.equal(dayAfter.calls.length, 0)
})

test("a far-future proposal date cannot dodge expiry", async () => {
  const future = encodeProposal({ ...PROPOSAL, createdOn: "2100-01-01" })
  const { calls, deps } = stub(OK_RESULT, "2026-12-10")
  const res = await handleReserve({ ...SAME, body: { token: future } }, deps)
  assert.equal(res.status, 400)
  assert.equal(calls.length, 0)
})

test("no connect_url means nothing to reserve, not a broken link", async () => {
  const { deps } = stub({})
  const res = await handleReserve({ ...SAME, body: { token: TOKEN } }, deps)
  assert.equal(res.status, 422)
  assert.equal(res.body.ok, false)
})

test("upstream failures map to safe messages and only transient ones are retryable", async () => {
  const cases: [number, number, boolean][] = [
    [404, 422, false],
    [422, 422, false],
    [401, 422, false],
    [429, 429, true],
    [503, 502, true],
  ]
  for (const [upstream, status, retryable] of cases) {
    const err = Object.assign(new Error("upstream"), { status: upstream, code: `http_${upstream}` })
    const { deps } = stub(err)
    const res = await handleReserve({ ...SAME, body: { token: TOKEN } }, deps)
    assert.equal(res.status, status, String(upstream))
    assert.equal(res.body.ok === false && res.body.error.retryable, retryable)
  }
})

test("the page render request is a read: create_application false", () => {
  const req = buildLookupRequest(PROPOSAL, { referenceId: "cape-preview-x", createApplication: false })
  assert.equal(req.create_application, false)
  assert.equal(req.customer_devices.length, 2)
})
