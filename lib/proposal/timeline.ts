/**
 * Installation timeline with estimated dates.
 *
 * Each step takes a number of business days and starts when every step it
 * depends on has finished. Permit and utility interconnection run side by
 * side, so install waits for whichever takes longer. Weekends are skipped;
 * public holidays are not modelled, which is why the page calls these
 * estimates.
 *
 * Pure, with no imports, so `node --test` loads it directly.
 */

export interface TimelineStepSpec {
  key: string
  title: string
  /** Customer copy. `{utility}` is replaced with the utility's name. */
  detail: string
  businessDays: number
  /** Keys of steps that must finish first. Empty means it starts at signing. */
  after: string[]
}

export interface TimelineStep {
  key: string
  title: string
  detail: string
  /** YYYY-MM-DD the step is expected to finish. */
  date: string
}

function parse(iso: string): Date {
  return new Date(`${iso}T12:00:00Z`)
}

function format(d: Date): string {
  return d.toISOString().slice(0, 10)
}

/** `iso` plus `days` business days. Saturday and Sunday never count. */
export function addBusinessDays(iso: string, days: number): string {
  const d = parse(iso)
  let left = Math.max(0, Math.floor(days))
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + 1)
    const dow = d.getUTCDay()
    if (dow !== 0 && dow !== 6) left--
  }
  return format(d)
}

/** Calendar days, for the proposal's expiry. */
export function addDays(iso: string, days: number): string {
  const d = parse(iso)
  d.setUTCDate(d.getUTCDate() + days)
  return format(d)
}

/**
 * Resolve every step to a finish date, in the order given. A step may only
 * depend on steps listed before it; anything else is a programming error.
 */
export function buildTimeline(
  signedOn: string,
  steps: readonly TimelineStepSpec[],
  utilityName: string,
): TimelineStep[] {
  const finished = new Map<string, string>()
  const out: TimelineStep[] = []

  for (const step of steps) {
    let start = signedOn
    for (const dep of step.after) {
      const end = finished.get(dep)
      if (!end) throw new Error(`Timeline step ${step.key} depends on ${dep}, which is not before it`)
      if (end > start) start = end
    }
    const date = addBusinessDays(start, step.businessDays)
    finished.set(step.key, date)
    out.push({
      key: step.key,
      title: step.title,
      detail: step.detail.replaceAll("{utility}", utilityName),
      date,
    })
  }

  return out
}

/** Today's date in UTC, as YYYY-MM-DD. */
export function todayUtc(now: Date = new Date()): string {
  return format(now)
}

/** Past its last valid day. Both dates are YYYY-MM-DD, so string order is date order. */
export function isExpired(createdOn: string, today: string, validDays: number): boolean {
  return today > addDays(createdOn, validDays)
}

/**
 * More than `graceDays` after today. The builder stamps the installer's local
 * date, which can run one day ahead of UTC; anything further is a hand-edited
 * link trying to dodge expiry.
 */
export function isFutureDated(createdOn: string, today: string, graceDays = 2): boolean {
  return createdOn > addDays(today, graceDays)
}

/**
 * The day the timeline counts from: the proposal date, or today once that has
 * passed, so a proposal opened a week later never shows steps in the past.
 */
export function signingDate(createdOn: string, today: string): string {
  return today > createdOn ? today : createdOn
}

/** "Tue, Jan 6" or "Tue, Jan 6, 2027" when the year differs from `relativeTo`. */
export function formatStepDate(iso: string, relativeTo?: string): string {
  const d = parse(iso)
  const sameYear = relativeTo ? relativeTo.slice(0, 4) === iso.slice(0, 4) : false
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: sameYear ? undefined : "numeric",
    timeZone: "UTC",
  })
}

/** "December 9, 2026". */
export function formatLongDate(iso: string): string {
  return parse(iso).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  })
}
