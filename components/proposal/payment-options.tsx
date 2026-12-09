"use client"

import { useState } from "react"
import { money, moneyExact } from "@/lib/format"
import type { CashOption, LeaseOption, LoanOption } from "@/lib/proposal/pricing"
import { Check } from "@/components/icons"

/**
 * The two ways to pay, side by side on desktop and stacked on a phone.
 *
 * Every number arrives computed from the server. The assumptions behind them
 * stay server side; this component only chooses which computed number to show.
 *
 * Ongoing money is never folded into a price. Each card shows it on its own
 * line, labelled per year, and only when it is above zero.
 */
export function PaymentOptions({
  lease,
  cash,
  loan,
  ongoingPerYear,
}: {
  lease: LeaseOption
  cash: CashOption
  loan: LoanOption
  ongoingPerYear: number
}) {
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <LeaseCard lease={lease} ongoingPerYear={ongoingPerYear} />
      <CashLoanCard cash={cash} loan={loan} ongoingPerYear={ongoingPerYear} />
    </div>
  )
}

function OptionShell({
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
    <article className="card deckle flex min-w-0 flex-col p-5 sm:p-7">
      <p className="label text-muted">{eyebrow}</p>
      <h3 className="display mt-3 text-[2rem] sm:text-[2.3rem]">{title}</h3>
      <p className="text-ink-soft mt-3 text-[0.9375rem] leading-relaxed">{blurb}</p>
      <div className="mt-6 flex flex-1 flex-col">{children}</div>
    </article>
  )
}

function YearlyBack({ amount }: { amount: number }) {
  if (!(amount > 0)) return null
  return (
    <div
      className="mt-6 flex items-center gap-3 rounded-xl px-4 py-3"
      style={{ background: "var(--shell-sunk)", border: "1px solid var(--line)" }}
    >
      <Check className="h-4 w-4 shrink-0" style={{ color: "var(--sun)" }} />
      <p className="text-[0.875rem] leading-snug">
        <span className="tabular font-semibold">+{money(amount)}</span>
        <span className="text-muted"> per year</span>
        <span className="text-ink-soft"> back to you from utility and grid programs, on top of this price</span>
      </p>
    </div>
  )
}

function Line({
  label,
  value,
  strong = false,
  note,
}: {
  label: string
  value: string
  strong?: boolean
  note?: string
}) {
  return (
    <div className={`flex items-baseline gap-4 py-2.5 ${strong ? "border-t" : ""}`}>
      <dt className={`min-w-0 flex-1 text-[0.875rem] ${strong ? "font-semibold" : "text-ink-soft"}`}>
        {label}
        {note && <span className="text-muted block text-[0.75rem] font-normal">{note}</span>}
      </dt>
      <dd className={`tabular shrink-0 text-[0.9375rem] ${strong ? "font-semibold" : ""}`}>{value}</dd>
    </div>
  )
}

function Monthly({ amount, before, beforeLabel }: { amount: number; before: number; beforeLabel: string }) {
  return (
    <div>
      {before > amount && (
        <p className="text-muted text-[0.875rem]">
          <s className="tabular">{moneyExact(before)}/mo</s> {beforeLabel}
        </p>
      )}
      <p className="mt-1 flex items-baseline gap-1.5">
        <span className="tabular display text-[2.8rem] leading-none sm:text-[3.2rem]">{moneyExact(amount)}</span>
        <span className="text-muted text-[0.9375rem]">/mo</span>
      </p>
    </div>
  )
}

function LeaseCard({ lease, ongoingPerYear }: { lease: LeaseOption; ongoingPerYear: number }) {
  const escalates = lease.annualEscalator > 0
  return (
    <OptionShell
      eyebrow="Option 1 · Financing"
      title="Lease"
      blurb="No money down. A financing partner owns, monitors, and services the battery, and you pay a monthly fee. The lessor collects your one-time rebates after install and builds them into that fee."
    >
      <Monthly amount={lease.monthly} before={lease.monthlyWithoutIncentives} beforeLabel="before rebates" />
      <p className="text-ink-soft mt-2 text-[0.875rem]">
        {lease.termYears} years,{" "}
        {escalates
          ? `rising ${(lease.annualEscalator * 100).toFixed(1)}% a year`
          : "the same payment every month"}
      </p>

      <dl className="mt-5 border-t pt-2">
        <Line label="System price" value={money(lease.systemPrice)} />
        {lease.incentivesApplied > 0 && (
          <Line label="One-time rebates applied" value={`−${money(lease.incentivesApplied)}`} />
        )}
        {lease.includesLessorTaxCredit && lease.lessorTaxCredit > 0 && (
          <Line label="Lessor's federal tax credit" value={`−${money(lease.lessorTaxCredit)}`} />
        )}
        <Line label="Amount the lease covers" value={money(lease.financed)} strong />
      </dl>

      {lease.includesLessorTaxCredit && (
        <p className="text-muted mt-2 text-[0.75rem] leading-snug">
          Lease price reflects the lessor&rsquo;s federal tax credit.
        </p>
      )}

      <div className="mt-auto">
        <YearlyBack amount={ongoingPerYear} />
      </div>
    </OptionShell>
  )
}

type CashMode = "full" | "loan"

function CashLoanCard({
  cash,
  loan,
  ongoingPerYear,
}: {
  cash: CashOption
  loan: LoanOption
  ongoingPerYear: number
}) {
  const [mode, setMode] = useState<CashMode>("full")

  return (
    <OptionShell
      eyebrow="Option 2 · Own it"
      title="Cash or loan"
      blurb="You own the battery outright. cape takes your one-time rebates off the price now and collects them from the programs after install. Pay in full or monthly."
    >
      <div
        role="group"
        aria-label="How to pay"
        className="grid grid-cols-2 gap-1 rounded-full p-1"
        style={{ background: "var(--shell-sunk)", border: "1px solid var(--line)" }}
      >
        {(
          [
            ["full", "Pay in full"],
            ["loan", "Monthly loan"],
          ] as const
        ).map(([value, label]) => {
          const active = mode === value
          return (
            <button
              key={value}
              type="button"
              aria-pressed={active}
              onClick={() => setMode(value)}
              className="label-sm rounded-full px-3 py-2.5 transition-colors"
              style={{
                background: active ? "var(--ink)" : "transparent",
                color: active ? "var(--paper)" : "var(--ink-soft)",
              }}
            >
              {label}
            </button>
          )
        })}
      </div>

      <div className="mt-5">
        {mode === "full" ? (
          <div>
            {cash.discount > 0 && (
              <p className="text-muted text-[0.875rem]">
                <s className="tabular">{money(cash.listPrice)}</s> list price
              </p>
            )}
            <p className="tabular display mt-1 text-[2.8rem] leading-none sm:text-[3.2rem]">
              {money(cash.netPrice)}
            </p>
            <p className="text-ink-soft mt-2 text-[0.875rem]">Due when the battery is installed</p>
          </div>
        ) : (
          <div>
            <Monthly amount={loan.monthly} before={loan.monthlyWithoutIncentives} beforeLabel="without rebates" />
            <p className="text-ink-soft mt-2 text-[0.875rem]">
              {loan.termYears} years at {(loan.apr * 100).toFixed(2)}% APR, no money down
            </p>
          </div>
        )}
      </div>

      <dl className="mt-5 border-t pt-2">
        <Line label="System price" value={money(cash.listPrice)} />
        {cash.discount > 0 && (
          <Line label="One-time rebates, taken off the price" value={`−${money(cash.discount)}`} />
        )}
        <Line label={mode === "full" ? "You pay" : "Amount financed"} value={money(cash.netPrice)} strong />
      </dl>

      <p className="text-muted mt-2 text-[0.75rem] leading-snug">
        No federal tax credit is included. The homeowner battery credit ended with 2025.
      </p>

      <div className="mt-auto">
        <YearlyBack amount={ongoingPerYear} />
      </div>
    </OptionShell>
  )
}
