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
        <span className="text-muted"> per year, projected,</span>
        <span className="text-ink-soft"> from incentive programs, paid to you separately</span>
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
      eyebrow="Option 1"
      title="Lease"
      blurb="The lessor owns and services the battery. You pay monthly with no money down, and the one-time incentives lower that payment."
    >
      <Monthly amount={lease.monthly} before={lease.monthlyWithoutIncentives} beforeLabel="before incentives" />
      <p className="text-ink-soft mt-2 text-[0.875rem]">
        {lease.termYears}-year term,{" "}
        {escalates
          ? `rising ${(lease.annualEscalator * 100).toFixed(1)}% a year`
          : "fixed payment"}
      </p>

      <dl className="mt-5 border-t pt-2">
        <Line label="System price" value={money(lease.systemPrice)} />
        {lease.incentivesApplied > 0 && (
          <Line label="One-time incentives" value={`−${money(lease.incentivesApplied)}`} />
        )}
        {lease.includesLessorTaxCredit && lease.lessorTaxCredit > 0 && (
          <Line label="Lessor's federal tax credit" value={`−${money(lease.lessorTaxCredit)}`} />
        )}
        <Line label="Lease amount" value={money(lease.financed)} strong />
      </dl>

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
      eyebrow="Option 2"
      title="Cash or loan"
      blurb="You own the battery. We take the one-time incentives off the price and collect them from the programs."
    >
      <div
        role="group"
        aria-label="How to pay"
        className="grid grid-cols-2 gap-1 rounded-full p-1"
        style={{ background: "var(--shell-sunk)", border: "1px solid var(--line)" }}
      >
        {(
          [
            ["full", "Cash"],
            ["loan", "Loan"],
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
            <p className="text-ink-soft mt-2 text-[0.875rem]">Due at install</p>
          </div>
        ) : (
          <div>
            <Monthly amount={loan.monthly} before={loan.monthlyWithoutIncentives} beforeLabel="before incentives" />
            <p className="text-ink-soft mt-2 text-[0.875rem]">
              {loan.termYears} years at {(loan.apr * 100).toFixed(2)}% APR, no money down
            </p>
          </div>
        )}
      </div>

      <dl className="mt-5 border-t pt-2">
        <Line label="System price" value={money(cash.listPrice)} />
        {cash.discount > 0 && (
          <Line label="One-time incentives" value={`−${money(cash.discount)}`} />
        )}
        <Line label={mode === "full" ? "You pay" : "Amount financed"} value={money(cash.netPrice)} strong />
      </dl>

      <p className="text-muted mt-2 text-[0.75rem] leading-snug">
        The federal tax credit for homeowner batteries ended after 2025, so this price includes none.
      </p>

      <div className="mt-auto">
        <YearlyBack amount={ongoingPerYear} />
      </div>
    </OptionShell>
  )
}
