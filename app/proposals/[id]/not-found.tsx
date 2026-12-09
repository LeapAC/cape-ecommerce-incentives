import Link from "next/link"
import { ArrowRight } from "@/components/icons"

/** A proposal URL that does not decode: edited, truncated, or never real. */
export default function ProposalNotFound() {
  return (
    <div className="mx-auto max-w-[44rem] px-4 pt-32 pb-24 sm:px-8">
      <p className="label text-muted">Battery proposal</p>
      <h1 className="display mt-4 text-[clamp(2.2rem,6vw,3.6rem)]">Proposal not found</h1>
      <p className="text-ink-soft mt-5 text-[0.9375rem] leading-relaxed">
        The link may be incomplete. Ask us to send it again.
      </p>
      <Link href="/proposals/new" className="btn btn-ink mt-8">
        Proposal builder
        <ArrowRight className="h-4 w-4" />
      </Link>
    </div>
  )
}
