import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { money } from "@/lib/format"
import { PAYOUT_LABEL, type IncentiveView, type Payout } from "@/lib/incentives/model"
import { locationLine } from "@/lib/incentives/location"
import { batteryName, getBattery, type Battery } from "@/lib/proposal/batteries"
import { decodeProposal, proposalNumber, PROPOSAL_VALID_DAYS, type Proposal } from "@/lib/proposal/token"
import { priceProposal, type ProposalPricing } from "@/lib/proposal/pricing"
import { ESSENTIALS_LOAD_KW, PRICING, TIMELINE } from "@/lib/proposal/assumptions"
import {
  addDays,
  buildTimeline,
  formatLongDate,
  formatStepDate,
  isExpired,
  isFutureDated,
  signingDate,
  todayUtc,
  type TimelineStep,
} from "@/lib/proposal/timeline"
import { lookupProposal } from "@/lib/proposal/lookup"
import { BatteryArt } from "@/components/proposal/battery-art"
import { PaymentOptions } from "@/components/proposal/payment-options"
import { ReserveButton } from "@/components/proposal/reserve-button"
import { ArrowLeft, Bolt, Info, Shield } from "@/components/icons"

/**
 * A home battery proposal, as an installer would hand it to a customer.
 *
 * Everything comes from the URL token and one server-side lookup with
 * `create_application: false`, so opening or refreshing this page never writes
 * to Leap. Only the reserve button does, through its own guarded route.
 */
export const dynamic = "force-dynamic"

export async function generateMetadata({ params }: PageProps<"/proposals/[id]">): Promise<Metadata> {
  const { id } = await params
  const decoded = decodeProposal(id)
  const proposal = decoded && !isFutureDated(decoded.createdOn, todayUtc()) ? decoded : null
  return {
    title: proposal ? `Battery proposal for ${proposal.customerName}` : "Proposal not found",
    robots: { index: false, follow: false },
  }
}

export default async function ProposalPage({ params }: PageProps<"/proposals/[id]">) {
  const { id } = await params
  const proposal = decodeProposal(id)
  if (!proposal) notFound()
  const battery = getBattery(proposal.battery)
  if (!battery) notFound()

  // A date well past today is a hand-edited link: it would never expire.
  const today = todayUtc()
  if (isFutureDated(proposal.createdOn, today)) notFound()

  const { view, failed } = await lookupProposal(proposal)
  const pricing = priceProposal(
    {
      battery: battery.key,
      quantity: proposal.quantity,
      oneTimeIncentives: view.installTotal + view.upfrontTotal,
      ongoingPerYear: view.ongoingTotal,
    },
    PRICING,
  )
  const utility = view.utilityName ?? "your utility"
  const expired = isExpired(proposal.createdOn, today, PROPOSAL_VALID_DAYS)
  const signOn = signingDate(proposal.createdOn, today)
  const timeline = buildTimeline(signOn, TIMELINE, utility)
  const validUntil = addDays(proposal.createdOn, PROPOSAL_VALID_DAYS)

  return (
    <div className="chart-lines">
      <div className="mx-auto max-w-[72rem] px-4 pt-24 pb-20 sm:px-8 sm:pt-28">
        <Link
          href="/proposals/new"
          className="label-sm text-muted hover:text-ink inline-flex items-center gap-2 transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Proposal builder
        </Link>

        <Header proposal={proposal} utility={view.utilityName} failed={failed} validUntil={validUntil} />
        {expired && (
          <div className="mt-6">
            <Notice>
              This proposal expired on {formatLongDate(validUntil)}. Prices, incentives, and dates may have
              changed, so ask your installer for a new one before you reserve anything.
            </Notice>
          </div>
        )}
        <SystemHero battery={battery} quantity={proposal.quantity} />
        <Incentives view={view} pricing={pricing} failed={failed} />

        <Section
          eyebrow="Payment options"
          title="Choose how to pay"
          blurb="Both options include the same incentives. They differ in who owns the battery and how the one-time money reaches you."
        >
          <PaymentOptions
            lease={pricing.lease}
            cash={pricing.cash}
            loan={pricing.loan}
            ongoingPerYear={pricing.ongoingPerYear}
          />
        </Section>

        <Timeline steps={timeline} signedOn={signOn} />

        <Reserve token={id} view={view} failed={failed} expired={expired} utility={utility} />

        <Assumptions battery={battery} pricing={pricing} />
      </div>
    </div>
  )
}

/* ── header ──────────────────────────────────────────────────────────────── */

function Header({
  proposal,
  utility,
  failed,
  validUntil,
}: {
  proposal: Proposal
  utility: string | null
  failed: boolean
  validUntil: string
}) {
  const facts: [string, string][] = [
    ["Home", locationLine({ kind: "address", ...proposal.address })],
    ["Utility", utility ?? (failed ? "Unavailable right now" : "Not found for this address")],
    ["Proposal date", formatLongDate(proposal.createdOn)],
    ["Valid until", formatLongDate(validUntil)],
  ]
  return (
    <header className="mt-8">
      <p className="label text-muted">
        Home battery proposal <span aria-hidden>·</span> No. {proposalNumber(proposal)}
      </p>
      <h1 className="display mt-4 text-[clamp(2.4rem,7vw,4.4rem)]">
        Prepared for <span className="wonk">{proposal.customerName}</span>
      </h1>
      <dl
        className="mt-8 grid grid-cols-1 gap-px overflow-hidden rounded-xl border sm:grid-cols-2 lg:grid-cols-4"
        style={{ background: "var(--line)" }}
      >
        {facts.map(([k, v]) => (
          <div key={k} className="min-w-0 px-4 py-4" style={{ background: "var(--shell)" }}>
            <dt className="label-sm text-muted">{k}</dt>
            <dd className="serif mt-2 text-[1rem] leading-snug break-words">{v}</dd>
          </div>
        ))}
      </dl>
    </header>
  )
}

/* ── the system ──────────────────────────────────────────────────────────── */

function SystemHero({ battery, quantity }: { battery: Battery; quantity: number }) {
  const kwh = battery.capacityKwh * quantity
  const kw = battery.powerKw * quantity
  const backupHours = Math.floor(kwh / ESSENTIALS_LOAD_KW)
  const specs: [string, string][] = [
    ["Storage", `${trim(kwh)} kWh`],
    ["Power", `${trim(kw)} kW`],
    ["Units", String(quantity)],
  ]

  return (
    <section className="card deckle mt-10 grid grid-cols-1 overflow-hidden md:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
      <div className="aspect-[4/3] md:aspect-auto md:min-h-[24rem]" style={{ background: "var(--shell-sunk)" }}>
        <BatteryArt art={battery.art} className="h-full w-full" />
      </div>
      <div className="min-w-0 p-5 sm:p-8">
        <p className="label text-muted">Your proposed system</p>
        <h2 className="display mt-3 text-[clamp(2rem,5vw,3rem)]">
          {quantity > 1 && <span className="tabular">{quantity} × </span>}
          {batteryName(battery)}
        </h2>
        <p className="text-ink-soft mt-4 text-[0.9375rem] leading-relaxed">{battery.blurb}</p>

        <dl className="mt-6 grid grid-cols-3 gap-px overflow-hidden rounded-xl border" style={{ background: "var(--line)" }}>
          {specs.map(([k, v]) => (
            <div key={k} className="min-w-0 px-3 py-3 sm:px-4" style={{ background: "var(--shell)" }}>
              <dt className="label-sm text-muted">{k}</dt>
              <dd className="tabular serif mt-2 text-[1.05rem] leading-tight">{v}</dd>
            </div>
          ))}
        </dl>

        <ul className="mt-6 grid grid-cols-1 gap-3">
          <li className="flex gap-3 text-[0.9375rem] leading-snug">
            <Shield className="mt-0.5 h-4 w-4 shrink-0" style={{ color: "var(--sun)" }} />
            <span className="text-ink-soft">
              <span className="text-ink font-semibold">Backup power.</span> When the grid goes down, the
              battery keeps your essentials running for about {backupHours} hours, longer with solar.
            </span>
          </li>
          <li className="flex gap-3 text-[0.9375rem] leading-snug">
            <Bolt className="mt-0.5 h-4 w-4 shrink-0" style={{ color: "var(--sun)" }} />
            <span className="text-ink-soft">
              <span className="text-ink font-semibold">Paid to help the grid.</span> Enrolled in a virtual
              power plant, the battery sends stored power to the grid during a few peak events a year. It
              always keeps a reserve for outages, and the programs pay you for each season.
            </span>
          </li>
        </ul>
      </div>
    </section>
  )
}

function trim(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")
}

/* ── incentives ──────────────────────────────────────────────────────────── */

const GROUP_TITLE: Record<Payout, string> = {
  install: "One-time, after install",
  upfront: "One-time, at purchase",
  ongoing: "Every year you stay enrolled",
}

function Incentives({
  view,
  pricing,
  failed,
}: {
  view: IncentiveView
  pricing: ProposalPricing
  failed: boolean
}) {
  const oneTime = view.installTotal + view.upfrontTotal

  return (
    <Section
      eyebrow="Your incentives"
      title={view.utilityName ? `What ${view.utilityName} customers get` : "Incentives at this address"}
      blurb="Leap checked every utility, state, and grid program for this battery at this home. One-time money lowers your price. Yearly money comes back to you on top."
    >
      {failed ? (
        <Notice>
          We could not check incentives right now, so the prices below show none applied. Reload the page
          to try again.
        </Notice>
      ) : !view.hasOffer ? (
        <Notice>
          {view.notice ??
            `No incentive programs pay for this battery${
              view.utilityName ? ` in ${view.utilityName} territory` : " at this address"
            } today.`}
        </Notice>
      ) : (
        <div className="card deckle p-5 sm:p-7">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {oneTime > 0 && (
              <Stat value={money(oneTime)} label="One-time" note="Taken off your price below. cape or the lessor collects it from each program." />
            )}
            {pricing.ongoingPerYear > 0 && (
              <Stat value={`${money(pricing.ongoingPerYear)}`} unit="/yr" label="Every year" note={PAYOUT_LABEL.ongoing.row} />
            )}
            {pricing.ongoingOverHorizon > 0 && (
              <Stat
                value={money(pricing.ongoingOverHorizon)}
                label={`${pricing.horizonYears} years of yearly payments`}
                note="At today's rates, not added to the one-time amount"
                soft
              />
            )}
          </div>

          <div className="mt-7 grid grid-cols-1 gap-6 border-t pt-6 md:grid-cols-2">
            {view.groups.map((group) => (
              <div key={group.when} className="min-w-0">
                <div className="flex items-baseline gap-3">
                  {/* Inline: .label is unlayered CSS and outranks a Tailwind leading class. */}
                  <h3 className="label text-muted" style={{ lineHeight: 1.5 }}>
                    {GROUP_TITLE[group.when]}
                  </h3>
                  <span className="tabular ml-auto text-[0.875rem] font-semibold">
                    {amountFor(group.when, group.total)}
                  </span>
                </div>
                <ul className="mt-3 grid grid-cols-1 gap-2">
                  {group.programs.map((p) => (
                    <li key={p.name} className="flex items-baseline gap-3 text-[0.875rem] leading-snug">
                      <span className="min-w-0 flex-1">
                        <span className="text-ink-soft">{p.name}</span>
                        {p.isPartnerOffer && (
                          <span
                            className="label-sm ml-2 inline-block rounded-full px-2 py-1 align-middle"
                            style={{ background: "var(--shell-sunk)", border: "1px solid var(--line)" }}
                          >
                            Virtual power plant
                          </span>
                        )}
                      </span>
                      <span className="tabular shrink-0">{amountFor(group.when, p.amount)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <p className="text-muted mt-6 border-t pt-4 text-[0.75rem] leading-snug">
            Estimates for this address and battery. Each program confirms final amounts in its own review,
            and yearly payments depend on staying enrolled.
          </p>
        </div>
      )}
    </Section>
  )
}

function amountFor(when: Payout, amount: number): string {
  if (when === "ongoing") return `${money(amount)}/yr`
  return money(amount)
}

function Stat({
  value,
  unit,
  label,
  note,
  soft = false,
}: {
  value: string
  unit?: string
  label: string
  note: string
  soft?: boolean
}) {
  return (
    <div
      className="min-w-0 rounded-xl px-4 py-4"
      style={{
        background: soft ? "transparent" : "var(--shell-sunk)",
        border: soft ? "1px dashed var(--line-strong)" : "1px solid var(--line)",
      }}
    >
      <p className="label-sm text-muted">{label}</p>
      <p className="mt-2 flex items-baseline gap-1">
        <span className="tabular display text-[2.2rem] leading-none">{value}</span>
        {unit && <span className="text-muted text-[0.875rem]">{unit}</span>}
      </p>
      <p className="text-ink-soft mt-2 text-[0.75rem] leading-snug">{note}</p>
    </div>
  )
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="card flex gap-3 p-5">
      <Info className="text-muted mt-0.5 h-4 w-4 shrink-0" />
      <p className="text-ink-soft text-[0.9375rem] leading-relaxed">{children}</p>
    </div>
  )
}

/* ── timeline ────────────────────────────────────────────────────────────── */

function Timeline({ steps, signedOn }: { steps: TimelineStep[]; signedOn: string }) {
  return (
    <Section
      eyebrow="Timeline"
      title="From signing to your first payment"
      blurb={`Estimated dates if you sign on ${formatLongDate(signedOn)}. Weekends are skipped, and holidays or utility backlogs can add time.`}
    >
      <ol className="card deckle grid grid-cols-1 p-5 sm:p-7">
        {steps.map((step, i) => (
          <li key={step.key} className="relative grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-4 pb-6 last:pb-0 sm:grid-cols-[1.5rem_9rem_minmax(0,1fr)]">
            {i < steps.length - 1 && (
              <span
                aria-hidden
                className="absolute top-6 bottom-0 left-[0.6875rem] w-px"
                style={{ background: "var(--line-strong)" }}
              />
            )}
            <span
              aria-hidden
              className="tabular relative z-10 flex h-6 w-6 items-center justify-center rounded-full text-[0.6875rem] font-semibold"
              style={{ background: i === steps.length - 1 ? "var(--sun)" : "var(--ink)", color: i === steps.length - 1 ? "var(--ink)" : "var(--paper)" }}
            >
              {i + 1}
            </span>
            <p className="label-sm text-muted tabular col-start-2 pt-1.5 sm:col-start-2 sm:row-start-1">
              {formatStepDate(step.date, signedOn)}
            </p>
            <div className="col-start-2 mt-1.5 min-w-0 sm:col-start-3 sm:row-start-1 sm:mt-0">
              <p className="serif text-[1.1rem] leading-tight">{step.title}</p>
              <p className="text-ink-soft mt-1 text-[0.875rem] leading-snug">{step.detail}</p>
            </div>
          </li>
        ))}
      </ol>
    </Section>
  )
}

/* ── reserve ─────────────────────────────────────────────────────────────── */

function Reserve({
  token,
  view,
  failed,
  expired,
  utility,
}: {
  token: string
  view: IncentiveView
  failed: boolean
  expired: boolean
  utility: string
}) {
  return (
    <section
      className="on-water grain relative mt-16 overflow-hidden rounded-2xl p-6 sm:p-10"
      style={{ background: "var(--deep)" }}
    >
      <div
        aria-hidden
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(70% 90% at 90% 0%, color-mix(in oklab, var(--sea) 70%, transparent) 0%, transparent 70%)",
        }}
      />
      <div className="relative grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-end">
        <div>
          <p className="label muted-water">Next step</p>
          <h2 className="display mt-4 text-[clamp(2rem,5vw,3.2rem)]">Reserve your incentives</h2>
          <p className="muted-water mt-4 max-w-[52ch] text-[0.9375rem] leading-relaxed">
            Program budgets and enrollment windows fill up. Reserving opens Leap Connect in a new tab, where
            you confirm your details, link your {utility} account, and sign each program&rsquo;s terms. Leap
            then files the applications and tracks every payment for you.
          </p>
        </div>
        <div className="lg:justify-self-end">
          {expired ? (
            <p className="muted-water flex gap-2 text-[0.875rem] leading-snug">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              This proposal has expired. Ask your installer for a new one to reserve incentives.
            </p>
          ) : view.hasOffer && !failed ? (
            <ReserveButton token={token} />
          ) : (
            <p className="muted-water flex gap-2 text-[0.875rem] leading-snug">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              There is nothing to reserve until a program pays for this battery at this address.
            </p>
          )}
        </div>
      </div>
    </section>
  )
}

/* ── assumptions ─────────────────────────────────────────────────────────── */

function Assumptions({ battery, pricing }: { battery: Battery; pricing: ProposalPricing }) {
  const unit = PRICING.installedPrice[battery.key]
  const { lease, loan } = PRICING
  return (
    <section className="mt-12 border-t pt-6">
      <h2 className="label text-muted">How these numbers are built</h2>
      <ul className="text-muted mt-4 grid grid-cols-1 gap-2 text-[0.75rem] leading-relaxed md:grid-cols-2 md:gap-x-10">
        <li>
          Installed price: {money(unit.firstUnit)} for the first {batteryName(battery)}
          {unit.additionalUnit > 0 && `, ${money(unit.additionalUnit)} for each additional unit`}, including
          hardware, gateway, labor, and permit. This system: {money(pricing.listPrice)}.
        </li>
        <li>
          Incentives come from Leap for this address and battery. cape, or the lessor for a lease, takes
          the one-time amounts off the price and collects them from each program, capped at the price.
          Yearly amounts go to you and are shown separately at today&rsquo;s rates.
        </li>
        <li>
          Lease: {lease.termYears} years,{" "}
          {lease.annualEscalator > 0
            ? `payments rising ${(lease.annualEscalator * 100).toFixed(1)}% a year`
            : "a fixed payment"}
          , priced at a {(lease.lessorRate * 100).toFixed(1)}% lessor rate.
          {lease.includesLessorTaxCredit &&
            ` Lease price reflects the lessor's ${Math.round(lease.lessorTaxCreditRate * 100)}% federal tax credit.`}
        </li>
        <li>
          Loan: {(loan.apr * 100).toFixed(2)}% APR over {loan.termYears} years with no money down. Cash and
          loan prices include no federal tax credit.
        </li>
        <li>
          Backup estimate assumes essentials draw {ESSENTIALS_LOAD_KW} kW on average. Dates count business
          days from the proposal date, or from today once that date has passed.
        </li>
        <li>cape is a demonstration installer. Prices and financing terms are illustrative.</li>
      </ul>
    </section>
  )
}

/* ── shared ──────────────────────────────────────────────────────────────── */

function Section({
  eyebrow,
  title,
  blurb,
  children,
}: {
  eyebrow: string
  title: string
  blurb: string
  children: React.ReactNode
}) {
  return (
    <section className="mt-16">
      <p className="label text-muted">{eyebrow}</p>
      <h2 className="display mt-3 text-[clamp(1.9rem,4.6vw,2.8rem)]">{title}</h2>
      <p className="text-ink-soft mt-3 max-w-[60ch] text-[0.9375rem] leading-relaxed">{blurb}</p>
      <div className="mt-7">{children}</div>
    </section>
  )
}
