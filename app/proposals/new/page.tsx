import type { Metadata } from "next"
import { PageBanner } from "@/components/page-banner"
import { ProposalBuilder } from "@/components/proposal/proposal-builder"

export const metadata: Metadata = {
  title: "Proposal builder",
  description: "Create a battery proposal with incentives for the customer’s address.",
  robots: { index: false, follow: false },
}

export default function NewProposalPage() {
  return (
    <>
      <PageBanner
        eyebrow="For installers"
        title="New battery proposal"
        blurb="Enter the customer’s address and battery. You get a proposal link with their incentives, a lease price, and a cash or loan price."
      />
      <div className="mx-auto max-w-[56rem] px-4 pb-24 sm:px-8">
        <ProposalBuilder />
      </div>
    </>
  )
}
