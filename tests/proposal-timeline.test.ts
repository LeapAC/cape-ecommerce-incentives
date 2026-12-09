import { test } from "node:test"
import assert from "node:assert/strict"
import {
  addBusinessDays,
  addDays,
  buildTimeline,
  isExpired,
  isFutureDated,
  signingDate,
  todayUtc,
  type TimelineStepSpec,
} from "../lib/proposal/timeline.ts"

test("business days skip weekends", () => {
  // 2026-12-09 is a Wednesday.
  assert.equal(addBusinessDays("2026-12-09", 1), "2026-12-10")
  assert.equal(addBusinessDays("2026-12-09", 3), "2026-12-14")
  assert.equal(addBusinessDays("2026-12-09", 5), "2026-12-16")
  // From a Saturday, the first business day is Monday.
  assert.equal(addBusinessDays("2026-12-12", 1), "2026-12-14")
  assert.equal(addBusinessDays("2026-12-09", 0), "2026-12-09")
})

test("a proposal is valid through its last day and expired the day after", () => {
  assert.equal(isExpired("2026-12-09", "2026-12-09", 30), false)
  assert.equal(isExpired("2026-12-09", "2027-01-08", 30), false)
  assert.equal(isExpired("2026-12-09", "2027-01-09", 30), true)
})

test("the timeline counts from today once the proposal date has passed", () => {
  assert.equal(signingDate("2026-12-09", "2026-12-09"), "2026-12-09")
  assert.equal(signingDate("2026-12-09", "2026-12-20"), "2026-12-20")
  // A proposal written ahead of the server's UTC day keeps its own date.
  assert.equal(signingDate("2026-12-10", "2026-12-09"), "2026-12-10")
})

test("a date more than two days ahead is a hand-edited link", () => {
  assert.equal(isFutureDated("2026-12-10", "2026-12-09"), false)
  assert.equal(isFutureDated("2026-12-11", "2026-12-09"), false)
  assert.equal(isFutureDated("2026-12-12", "2026-12-09"), true)
  assert.equal(isFutureDated("2100-01-01", "2026-12-09"), true)
})

test("todayUtc uses the UTC calendar day", () => {
  assert.equal(todayUtc(new Date("2026-12-10T03:00:00Z")), "2026-12-10")
})

test("calendar days cross month and year ends", () => {
  assert.equal(addDays("2026-12-09", 30), "2027-01-08")
})

const STEPS: TimelineStepSpec[] = [
  { key: "survey", title: "Survey", detail: "", businessDays: 5, after: [] },
  { key: "permit", title: "Permit", detail: "", businessDays: 10, after: ["survey"] },
  { key: "ix", title: "Interconnection", detail: "Apply to {utility}.", businessDays: 20, after: ["survey"] },
  { key: "install", title: "Install", detail: "", businessDays: 5, after: ["permit", "ix"] },
]

test("a step waits for the slowest step it depends on", () => {
  const t = buildTimeline("2026-12-09", STEPS, "Eversource")
  const by = Object.fromEntries(t.map((s) => [s.key, s.date]))
  assert.equal(by.survey, "2026-12-16")
  assert.equal(by.permit, addBusinessDays("2026-12-16", 10))
  assert.equal(by.ix, addBusinessDays("2026-12-16", 20))
  assert.equal(by.install, addBusinessDays(by.ix, 5))
  assert.equal(t.find((s) => s.key === "ix")?.detail, "Apply to Eversource.")
})

test("a dependency on a later step is a programming error", () => {
  assert.throws(() =>
    buildTimeline("2026-12-09", [{ key: "a", title: "", detail: "", businessDays: 1, after: ["b"] }], "X"),
  )
})
