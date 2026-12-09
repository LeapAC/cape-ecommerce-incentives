"use client"

import Link from "next/link"
import { useRef, useState } from "react"
import { US_STATES } from "@/lib/address"
import { BATTERIES, batteryName, getBattery, type BatteryKey } from "@/lib/proposal/batteries"
import { DEFAULT_PRESET, PRESETS, type ProposalPreset } from "@/lib/proposal/presets"
import { encodeProposal, validateProposal } from "@/lib/proposal/token"
import { BatteryArt } from "./battery-art"
import { ArrowRight, Check, Info, Minus, Plus } from "@/components/icons"

interface Draft {
  customerName: string
  address_line_1: string
  address_line_2: string
  city: string
  state: string
  zip_code: string
  battery: BatteryKey
  quantity: number
}

function fromPreset(p: ProposalPreset): Draft {
  return {
    customerName: p.customerName,
    address_line_1: p.address.address_line_1,
    address_line_2: p.address.address_line_2,
    city: p.address.city,
    state: p.address.state,
    zip_code: p.address.zip_code,
    battery: p.battery,
    quantity: p.quantity,
  }
}

/** Today in the installer's own time zone, as YYYY-MM-DD. */
function localToday(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/**
 * The installer's side: the same lookup inputs as the storefront (name, full
 * address, device, quantity) and nothing else. Prices and terms are server
 * side, so there is nothing to type in for them.
 *
 * Building a proposal writes nothing anywhere. It encodes the inputs into a
 * link; the proposal page runs a read-only lookup when it opens.
 */
export function ProposalBuilder() {
  const [draft, setDraft] = useState<Draft>(() => fromPreset(DEFAULT_PRESET))
  const [presetId, setPresetId] = useState<string | null>(DEFAULT_PRESET.id)
  const [error, setError] = useState<string | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const resultRef = useRef<HTMLDivElement>(null)

  const battery = getBattery(draft.battery) ?? BATTERIES[0]

  function update(patch: Partial<Draft>) {
    setDraft((d) => ({ ...d, ...patch }))
    setPresetId(null)
    setUrl(null)
    setError(null)
  }

  function applyPreset(p: ProposalPreset) {
    setDraft(fromPreset(p))
    setPresetId(p.id)
    setUrl(null)
    setError(null)
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const proposal = validateProposal({
      customerName: draft.customerName,
      address: {
        address_line_1: draft.address_line_1,
        address_line_2: draft.address_line_2,
        city: draft.city,
        state: draft.state,
        zip_code: draft.zip_code,
        country_code: "US",
      },
      battery: draft.battery,
      quantity: draft.quantity,
      createdOn: localToday(),
    })
    if (!proposal) {
      setError("Fill in the customer's name and a full street address: street, city, state, and a five-digit ZIP.")
      setUrl(null)
      return
    }
    let token: string
    try {
      token = encodeProposal(proposal)
    } catch {
      setError("This proposal is too long to fit in a link. Shorten the name or address.")
      setUrl(null)
      return
    }
    setError(null)
    setCopied(false)
    setUrl(`${window.location.origin}/proposals/${token}`)
    requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }))
  }

  async function copy() {
    if (!url) return
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <form onSubmit={submit} className="grid grid-cols-1 gap-10" noValidate>
      {/* ── examples ──────────────────────────────────────────────────── */}
      <fieldset>
        <legend className="label text-muted">Start from an example</legend>
        <div className="mt-4 flex flex-wrap gap-2">
          {PRESETS.map((p) => {
            const active = presetId === p.id
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p)}
                aria-pressed={active}
                className="btn btn-sm"
                style={{
                  background: active ? "var(--ink)" : "var(--shell)",
                  color: active ? "var(--paper)" : "var(--ink)",
                  border: "1px solid var(--line)",
                }}
              >
                {active && <Check className="h-3.5 w-3.5" />}
                {p.label}
              </button>
            )
          })}
        </div>
      </fieldset>

      {/* ── customer ──────────────────────────────────────────────────── */}
      <fieldset className="grid grid-cols-1 gap-4">
        <legend className="label text-muted mb-4">Customer and home</legend>
        <Field label="Customer name" id="customerName">
          <input
            id="customerName"
            className="field"
            autoComplete="off"
            value={draft.customerName}
            onChange={(e) => update({ customerName: e.target.value })}
            maxLength={80}
            required
          />
        </Field>
        <Field label="Street address" id="address_line_1">
          <input
            id="address_line_1"
            className="field"
            autoComplete="off"
            value={draft.address_line_1}
            onChange={(e) => update({ address_line_1: e.target.value })}
            required
          />
        </Field>
        <Field label="Apartment or unit (optional)" id="address_line_2">
          <input
            id="address_line_2"
            className="field"
            autoComplete="off"
            value={draft.address_line_2}
            onChange={(e) => update({ address_line_2: e.target.value })}
          />
        </Field>
        <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-4 sm:grid-cols-[minmax(0,1fr)_7rem_9rem]">
          <Field label="City" id="city" className="col-span-2 sm:col-span-1">
            <input
              id="city"
              className="field"
              autoComplete="off"
              value={draft.city}
              onChange={(e) => update({ city: e.target.value })}
              required
            />
          </Field>
          <Field label="State" id="state">
            <select
              id="state"
              className="field"
              value={draft.state}
              onChange={(e) => update({ state: e.target.value })}
              required
            >
              <option value="">State</option>
              {US_STATES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </Field>
          <Field label="ZIP" id="zip_code">
            <input
              id="zip_code"
              className="field tabular"
              inputMode="numeric"
              autoComplete="off"
              maxLength={5}
              value={draft.zip_code}
              onChange={(e) => update({ zip_code: e.target.value.replace(/\D/g, "") })}
              required
            />
          </Field>
        </div>
      </fieldset>

      {/* ── system ────────────────────────────────────────────────────── */}
      <fieldset>
        <legend className="label text-muted">Battery</legend>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3" role="group" aria-label="Battery">
          {BATTERIES.map((b) => {
            const active = b.key === draft.battery
            return (
              <button
                key={b.key}
                type="button"
                aria-pressed={active}
                onClick={() => update({ battery: b.key, quantity: Math.min(draft.quantity, b.maxUnits) })}
                className="card flex items-center gap-4 p-3 text-left transition-shadow sm:flex-col sm:items-stretch sm:p-0"
                style={{
                  borderColor: active ? "var(--ink)" : "var(--line)",
                  boxShadow: active ? "0 0 0 1px var(--ink)" : undefined,
                }}
              >
                <BatteryArt art={b.art} className="aspect-square w-20 shrink-0 rounded-lg sm:w-full sm:rounded-none" />
                <span className="min-w-0 sm:px-4 sm:pb-4">
                  <span className="label-sm text-muted block">{b.manufacturer}</span>
                  <span className="serif mt-1.5 block text-[1.05rem] leading-tight">{b.model}</span>
                  <span className="text-ink-soft tabular mt-1 block text-[0.8125rem]">
                    {b.capacityKwh} kWh · {b.powerKw} kW
                  </span>
                </span>
              </button>
            )
          })}
        </div>

        <div className="mt-5 flex items-center gap-4">
          <span className="label text-muted" id="qty-label">
            Units
          </span>
          <div
            className="flex items-center rounded-full border"
            style={{ background: "var(--shell)" }}
            role="group"
            aria-labelledby="qty-label"
          >
            <button
              type="button"
              className="flex h-10 w-10 items-center justify-center disabled:opacity-40"
              onClick={() => update({ quantity: Math.max(1, draft.quantity - 1) })}
              disabled={draft.quantity <= 1}
              aria-label="One fewer unit"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="tabular w-8 text-center font-semibold" aria-live="polite">
              {draft.quantity}
            </span>
            <button
              type="button"
              className="flex h-10 w-10 items-center justify-center disabled:opacity-40"
              onClick={() => update({ quantity: Math.min(battery.maxUnits, draft.quantity + 1) })}
              disabled={draft.quantity >= battery.maxUnits}
              aria-label="One more unit"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
          <span className="text-muted tabular text-[0.8125rem]">
            {Math.round(battery.capacityKwh * draft.quantity * 100) / 100} kWh total
          </span>
        </div>
      </fieldset>

      {/* ── result ────────────────────────────────────────────────────── */}
      <div ref={resultRef} className="grid grid-cols-1 gap-4 border-t pt-8">
        {error && (
          <p className="text-ink-soft flex gap-2 text-[0.875rem] leading-snug" role="alert">
            <Info className="mt-0.5 h-4 w-4 shrink-0" style={{ color: "var(--coral)" }} />
            {error}
          </p>
        )}

        {!url ? (
          <button type="submit" className="btn btn-ink w-full sm:w-auto sm:justify-self-start">
            Create proposal
            <ArrowRight className="h-4 w-4" />
          </button>
        ) : (
          <div className="card deckle grid grid-cols-1 gap-4 p-5 sm:p-6">
            <div>
              <p className="label text-muted">Proposal ready</p>
              <p className="serif mt-2 text-[1.15rem] leading-snug">
                {draft.quantity > 1 ? `${draft.quantity} × ` : ""}
                {batteryName(battery)} for {draft.customerName.trim()}
              </p>
            </div>
            <label htmlFor="proposal-url" className="sr-only">
              Proposal link
            </label>
            <input
              id="proposal-url"
              readOnly
              value={url}
              onFocus={(e) => e.currentTarget.select()}
              className="field text-[0.8125rem]"
            />
            <div className="flex flex-col gap-2 sm:flex-row">
              <Link href={new URL(url).pathname} className="btn btn-pop">
                Open proposal
                <ArrowRight className="h-4 w-4" />
              </Link>
              <button type="button" onClick={copy} className="btn btn-ghost">
                {copied ? "Link copied" : "Copy link"}
              </button>
            </div>
            <p className="text-muted text-[0.75rem] leading-snug">
              The link holds the whole proposal. Anyone with it sees the customer&rsquo;s name and address.
            </p>
          </div>
        )}
      </div>
    </form>
  )
}

function Field({
  label,
  id,
  className,
  children,
}: {
  label: string
  id: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <div className={`grid grid-cols-1 gap-2 ${className ?? ""}`}>
      <label htmlFor={id} className="label-sm text-muted">
        {label}
      </label>
      {children}
    </div>
  )
}
