import Link from "next/link"
import { ArrowRight } from "@/components/icons"

/** A proposal URL that does not decode: edited, truncated, or never real. */
export default function ProposalNotFound() {
  return (
    <div className="mx-auto max-w-[44rem] px-4 pt-32 pb-24 sm:px-8">
      <p className="label text-muted">Home battery proposal</p>
      <h1 className="display mt-4 text-[clamp(2.2rem,6vw,3.6rem)]">This proposal link is not valid</h1>
      <p className="text-ink-soft mt-5 text-[0.9375rem] leading-relaxed">
        The link may have been cut short when it was copied, or edited by hand. Ask your installer to send
        it again, or build a new proposal.
      </p>
      <Link href="/proposals/new" className="btn btn-ink mt-8">
        Build a proposal
        <ArrowRight className="h-4 w-4" />
      </Link>
    </div>
  )
}
