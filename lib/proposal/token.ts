/**
 * A proposal lives in its URL.
 *
 * cape has no database, so `/proposals/[id]` carries everything the page needs:
 * the customer, the full address, the battery, the quantity, and the date the
 * proposal was written. The id is base64url JSON, validated on every decode,
 * because anyone can edit a URL.
 *
 * Pure and universal: the builder encodes in the browser, the page and the
 * reserve route decode on the server, and `node --test` loads it directly.
 */

import { getBattery, type BatteryKey } from "./batteries.ts"
import { addressLocation, type PostalAddress } from "../incentives/location.ts"

export interface Proposal {
  customerName: string
  address: PostalAddress
  battery: BatteryKey
  quantity: number
  /** YYYY-MM-DD, the day the proposal was written. Dates on the page count from it. */
  createdOn: string
}

/** Compact wire shape, so the URL stays short. */
interface Wire {
  v: 1
  n: string
  a: [string, string, string, string, string]
  b: string
  q: number
  d: string
}

export const MAX_NAME_LENGTH = 80
export const MAX_FIELD_LENGTH = 120
/** A real token is about 250 characters. Anything far past that is not ours. */
export const MAX_TOKEN_LENGTH = 1200

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ""
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

function fromBase64Url(token: string): string | null {
  if (!/^[A-Za-z0-9_-]+$/.test(token)) return null
  try {
    const padded = token.replace(/-/g, "+").replace(/_/g, "/")
    const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4))
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes)
  } catch {
    return null
  }
}

/** A real calendar date in YYYY-MM-DD, not just the right shape. */
export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const d = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value
}

/**
 * Check and normalise a proposal. Returns null for anything a page should not
 * render: a blank name, a ZIP-only or half-filled address, an unknown battery,
 * a quantity outside what the battery allows, or a bad date.
 */
export function validateProposal(raw: Partial<Proposal> | null | undefined): Proposal | null {
  if (!raw || typeof raw !== "object") return null

  const name = typeof raw.customerName === "string" ? raw.customerName.trim() : ""
  if (!name || name.length > MAX_NAME_LENGTH) return null

  const a = raw.address
  if (!a || typeof a !== "object") return null
  const fields = [a.address_line_1, a.address_line_2 ?? "", a.city, a.state, a.zip_code]
  if (fields.some((f) => typeof f !== "string" || f.length > MAX_FIELD_LENGTH)) return null
  // A full street address only. A proposal is pinned to one home, so a ZIP
  // centroid is never good enough.
  const location = addressLocation({ ...a, country_code: "US" })
  if (!location || location.kind !== "address") return null
  if (!/^[A-Z]{2}$/.test(location.state)) return null

  const battery = getBattery(raw.battery)
  if (!battery) return null

  const quantity = raw.quantity
  if (
    typeof quantity !== "number" ||
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > battery.maxUnits
  ) {
    return null
  }

  if (!isIsoDate(raw.createdOn)) return null

  const address: PostalAddress = {
    address_line_1: location.address_line_1,
    address_line_2: location.address_line_2,
    city: location.city,
    state: location.state,
    zip_code: location.zip_code,
    country_code: "US",
  }
  return { customerName: name, address, battery: battery.key, quantity, createdOn: raw.createdOn }
}

export function encodeProposal(input: Proposal): string {
  const p = validateProposal(input)
  if (!p) throw new Error("Cannot encode an invalid proposal")
  const wire: Wire = {
    v: 1,
    n: p.customerName,
    a: [p.address.address_line_1, p.address.address_line_2, p.address.city, p.address.state, p.address.zip_code],
    b: p.battery,
    q: p.quantity,
    d: p.createdOn,
  }
  return toBase64Url(JSON.stringify(wire))
}

/** The proposal in a URL segment, or null when the segment is not a valid one. */
export function decodeProposal(token: unknown): Proposal | null {
  if (typeof token !== "string" || token.length === 0 || token.length > MAX_TOKEN_LENGTH) return null
  const json = fromBase64Url(token)
  if (json === null) return null

  let wire: unknown
  try {
    wire = JSON.parse(json)
  } catch {
    return null
  }
  if (!wire || typeof wire !== "object" || Array.isArray(wire)) return null
  const w = wire as Partial<Wire>
  if (w.v !== 1 || !Array.isArray(w.a) || w.a.length !== 5) return null

  const [line1, line2, city, state, zip] = w.a
  return validateProposal({
    customerName: w.n,
    address: {
      address_line_1: line1,
      address_line_2: line2,
      city,
      state,
      zip_code: zip,
      country_code: "US",
    },
    battery: w.b as BatteryKey,
    quantity: w.q,
    createdOn: w.d,
  })
}

/**
 * A stable, URL-safe id for the proposal: the same inputs always give the same
 * id, so a repeated "Reserve" click upserts one application instead of
 * creating a second. 32-bit FNV-1a, twice with different seeds, over the
 * canonical encoding. Not a security boundary: it only has to be stable and
 * spread out.
 */
export function proposalId(p: Proposal): string {
  const canonical = encodeProposal(p)
  const fnv = (seed: number) => {
    let h = seed >>> 0
    for (let i = 0; i < canonical.length; i++) {
      h ^= canonical.charCodeAt(i)
      h = Math.imul(h, 0x01000193) >>> 0
    }
    return h.toString(36).padStart(7, "0")
  }
  return `${fnv(0x811c9dc5)}${fnv(0x2f6b1e3d)}`
}

/** Leap reference for the reserve call. Matches ^[A-Za-z0-9_-]+$. */
export function proposalReference(p: Proposal): string {
  return `cape-proposal-${proposalId(p)}`
}

/** "P-4K2Q9X", for the page header. Display only. */
export function proposalNumber(p: Proposal): string {
  return `P-${proposalId(p).slice(0, 6).toUpperCase()}`
}
