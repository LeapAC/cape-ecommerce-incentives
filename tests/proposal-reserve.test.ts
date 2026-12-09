import { test } from "node:test"
import assert from "node:assert/strict"
import { buildLookupRequest, handleReserve, type ReserveDeps } from "../lib/proposal/reserve.ts"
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

function stub(result: Partial<EligibilityResult> | Error, today = "2026-12-10") {
  const calls: EligibilityRequest[] = []
  const deps: ReserveDeps = {
    lookup: async (req) => {
      calls.push(req)
      if (result instanceof Error) throw result
      return { reference_id: req.reference_id, ...result } as EligibilityResult
    },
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
    { device_id: "ff621adc-54f8-4476-9e38-3455d503f06d", partner_device_reference: "powerwall-3-1" },
    { device_id: "ff621adc-54f8-4476-9e38-3455d503f06d", partner_device_reference: "powerwall-3-2" },
  ])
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
