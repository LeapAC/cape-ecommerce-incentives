import { test } from "node:test"
import assert from "node:assert/strict"
import {
  decodeProposal,
  encodeProposal,
  isIsoDate,
  MAX_TOKEN_LENGTH,
  proposalId,
  proposalNumber,
  proposalReference,
  type Proposal,
} from "../lib/proposal/token.ts"

const BASE: Proposal = {
  customerName: "Jordan Alvarez",
  address: {
    address_line_1: "240 Farmington Ave",
    address_line_2: "",
    city: "Hartford",
    state: "CT",
    zip_code: "06105",
    country_code: "US",
  },
  battery: "powerwall-3",
  quantity: 1,
  createdOn: "2026-12-09",
}

function rawToken(wire: unknown): string {
  return Buffer.from(JSON.stringify(wire), "utf8").toString("base64url")
}

test("a proposal survives an encode and decode round trip", () => {
  const token = encodeProposal(BASE)
  assert.match(token, /^[A-Za-z0-9_-]+$/)
  assert.deepEqual(decodeProposal(token), BASE)
})

test("non-ASCII names round trip", () => {
  const p = { ...BASE, customerName: "Zoë Ñúñez-Øberg 李" }
  assert.equal(decodeProposal(encodeProposal(p))?.customerName, p.customerName)
})

test("decode trims and uppercases like the lookup address model", () => {
  const token = rawToken({
    v: 1,
    n: "  Jordan Alvarez ",
    a: [" 240 Farmington Ave ", "", "Hartford ", "ct", "06105"],
    b: "powerwall-3",
    q: 1,
    d: "2026-12-09",
  })
  assert.deepEqual(decodeProposal(token), BASE)
})

test("rejects garbage tokens", () => {
  for (const t of [
    "",
    "not base64!",
    "%%%",
    "abc",
    rawToken("a string"),
    rawToken([1, 2]),
    rawToken(null),
    "A".repeat(5000),
    undefined,
    42,
  ]) {
    assert.equal(decodeProposal(t), null, String(t).slice(0, 30))
  }
})

test("rejects a ZIP-only or half-filled address", () => {
  const wire = { v: 1, n: "J", b: "powerwall-3", q: 1, d: "2026-12-09" }
  for (const a of [
    ["", "", "", "", "06105"],
    ["240 Farmington Ave", "", "", "CT", "06105"],
    ["240 Farmington Ave", "", "Hartford", "", "06105"],
    ["240 Farmington Ave", "", "Hartford", "CT", "6105"],
    ["240 Farmington Ave", "", "Hartford", "Connecticut", "06105"],
    ["240 Farmington Ave", "", "Hartford", "CT"],
    "240 Farmington Ave, Hartford CT",
  ]) {
    assert.equal(decodeProposal(rawToken({ ...wire, a })), null, JSON.stringify(a))
  }
})

test("rejects unknown batteries, bad quantities, bad dates, and wrong versions", () => {
  const ok = { v: 1, n: "J", a: ["1 Main St", "", "Hartford", "CT", "06105"], b: "powerwall-3", q: 1, d: "2026-12-09" }
  assert.ok(decodeProposal(rawToken(ok)))
  for (const bad of [
    { ...ok, b: "powerwall-2" },
    { ...ok, q: 0 },
    { ...ok, q: 5 },
    { ...ok, q: 1.5 },
    { ...ok, q: "2" },
    { ...ok, d: "2026-02-30" },
    { ...ok, d: "12/09/2026" },
    { ...ok, v: 2 },
    { ...ok, n: "" },
    { ...ok, n: "x".repeat(81) },
  ]) {
    assert.equal(decodeProposal(rawToken(bad)), null, JSON.stringify(bad))
  }
})

test("encode refuses an invalid proposal rather than minting a dead link", () => {
  assert.throws(() => encodeProposal({ ...BASE, quantity: 0 }))
  assert.throws(() => encodeProposal({ ...BASE, address: { ...BASE.address, city: "" } }))
})

test("the id is stable for the same inputs and changes with any input", () => {
  assert.equal(proposalId(BASE), proposalId({ ...BASE }))
  // Whitespace and case differences normalise to the same proposal.
  assert.equal(proposalId(BASE), proposalId({ ...BASE, customerName: " Jordan Alvarez " }))
  const others = [
    { ...BASE, quantity: 2 },
    { ...BASE, battery: "apower-2" as const },
    { ...BASE, createdOn: "2026-12-10" },
    { ...BASE, customerName: "Jordan Alvares" },
    { ...BASE, address: { ...BASE.address, address_line_1: "242 Farmington Ave" } },
  ]
  const ids = new Set([proposalId(BASE), ...others.map(proposalId)])
  assert.equal(ids.size, others.length + 1)
})

test("the Leap reference follows the home and system, not the name or the date", () => {
  const ref = proposalReference(BASE)
  // Re-issuing tomorrow or fixing the name must reserve the same application.
  assert.equal(proposalReference({ ...BASE, createdOn: "2026-12-10" }), ref)
  assert.equal(proposalReference({ ...BASE, customerName: "Jordan Alvares" }), ref)
  assert.equal(
    proposalReference({ ...BASE, address: { ...BASE.address, address_line_1: "240 farmington ave", state: "ct" } }),
    ref,
  )
  // A different home or system is a different application.
  for (const other of [
    { ...BASE, quantity: 2 },
    { ...BASE, battery: "apower-2" as const },
    { ...BASE, address: { ...BASE.address, address_line_1: "242 Farmington Ave" } },
    { ...BASE, address: { ...BASE.address, address_line_2: "Unit 2" } },
  ]) {
    assert.notEqual(proposalReference(other), ref, JSON.stringify(other))
  }
})

test("proposal dates outside 2025 to 2100 are refused", () => {
  const ok = { v: 1, n: "J", a: ["1 Main St", "", "Hartford", "CT", "06105"], b: "powerwall-3", q: 1 }
  assert.ok(decodeProposal(rawToken({ ...ok, d: "2025-01-01" })))
  assert.ok(decodeProposal(rawToken({ ...ok, d: "2100-12-31" })))
  for (const d of ["0000-01-01", "2024-12-31", "2101-01-01", "9999-12-31"]) {
    assert.equal(decodeProposal(rawToken({ ...ok, d })), null, d)
  }
})

test("control characters are refused, so no field can blow up the link length", () => {
  const ctl = "\u0001".repeat(10)
  assert.equal(encodeOr(null, { ...BASE, customerName: `J${ctl}` }), null)
  assert.equal(encodeOr(null, { ...BASE, address: { ...BASE.address, city: `Hart${ctl}ford` } }), null)
  assert.equal(encodeOr(null, { ...BASE, address: { ...BASE.address, address_line_2: "\u0085" } }), null)
})

test("lone surrogates are refused and paired ones are kept", () => {
  assert.equal(encodeOr(null, { ...BASE, customerName: "J\ud800" }), null)
  assert.equal(encodeOr(null, { ...BASE, address: { ...BASE.address, city: "\udc00x" } }), null)
  const emoji = { ...BASE, customerName: "Jo \ud83d\ude00" }
  assert.deepEqual(decodeProposal(encodeProposal(emoji)), emoji)
})

function encodeOr(fallback: null, p: Proposal): string | null {
  try {
    return encodeProposal(p)
  } catch {
    return fallback
  }
}

test("the longest valid proposal, in 3-byte characters, fits under the cap and decodes", () => {
  const long = {
    ...BASE,
    customerName: "李".repeat(80),
    address: {
      address_line_1: "道".repeat(120),
      address_line_2: "楼".repeat(120),
      city: "市".repeat(120),
      state: "CT",
      zip_code: "06105",
      country_code: "US",
    },
  }
  const token = encodeProposal(long)
  assert.ok(token.length <= MAX_TOKEN_LENGTH, String(token.length))
  assert.deepEqual(decodeProposal(token), long)
})

test("every proposal the builder can encode also decodes", () => {
  const long = {
    ...BASE,
    customerName: "É".repeat(80),
    address: {
      address_line_1: "Ü".repeat(120),
      address_line_2: "Ø".repeat(120),
      city: "Ñ".repeat(120),
      state: "CT",
      zip_code: "06105",
      country_code: "US",
    },
  }
  const token = encodeProposal(long)
  assert.deepEqual(decodeProposal(token), long)
})

test("the Leap reference is URL safe and fits the reference pattern", () => {
  const ref = proposalReference(BASE)
  assert.match(ref, /^cape-proposal-[0-9a-z]{14}$/)
  assert.match(ref, /^[A-Za-z0-9_-]{1,64}$/)
  assert.match(proposalNumber(BASE), /^P-[0-9A-Z]{6}$/)
})

test("isIsoDate checks the calendar, not only the shape", () => {
  assert.ok(isIsoDate("2028-02-29"))
  assert.equal(isIsoDate("2027-02-29"), false)
  assert.equal(isIsoDate("2026-13-01"), false)
})
