import type { Metadata } from "next"
import { PageBanner } from "@/components/page-banner"
import { ProposalBuilder } from "@/components/proposal/proposal-builder"

export const metadata: Metadata = {
  title: "Proposal builder",
  description: "Build a home battery proposal with incentives checked at the customer's address.",
  robots: { index: false, follow: false },
}

export default function NewProposalPage() {
  return (
    <>
      <PageBanner
        eyebrow="Installer tools"
        title="Build a battery proposal"
        blurb="Enter the customer and the system. You get a proposal link with incentives checked at their address, priced as a lease and as cash or a loan."
      />
      <div className="mx-auto max-w-[56rem] px-4 pb-24 sm:px-8">
        <ProposalBuilder />
      </div>
    </>
  )
}
