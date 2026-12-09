"use client"

import { useState } from "react"
import type { ReserveBody } from "@/lib/proposal/reserve"
import { ArrowRight, Info } from "@/components/icons"

type State =
  | { kind: "idle" }
  | { kind: "working" }
  | { kind: "opened"; url: string }
  | { kind: "error"; message: string; retryable: boolean }

/**
 * Creates the customer's Leap application and opens Leap Connect in a new tab.
 *
 * The tab is opened on the click itself, before the request: a window opened
 * after an await counts as a pop-up and Safari blocks it. When the link comes
 * back the tab is sent there; on failure it is closed again.
 */
export function ReserveButton({ token }: { token: string }) {
  const [state, setState] = useState<State>({ kind: "idle" })

  async function reserve() {
    if (state.kind === "working") return
    const tab = window.open("", "_blank")
    if (tab) {
      tab.opener = null
      // Leap can take several seconds; say so rather than leave a blank tab.
      try {
        tab.document.title = "Opening Leap Connect"
        tab.document.body.textContent = "Opening Leap Connect. This can take a few seconds."
      } catch {
        /* a browser that isolates the new tab: it stays blank until the link arrives */
      }
    }
    setState({ kind: "working" })

    try {
      const res = await fetch("/api/proposals/reserve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      })
      const body = (await res.json()) as ReserveBody
      if (!body.ok) {
        tab?.close()
        setState({ kind: "error", message: body.error.message, retryable: body.error.retryable })
        return
      }
      if (tab) tab.location.href = body.connectUrl
      else window.location.assign(body.connectUrl)
      setState({ kind: "opened", url: body.connectUrl })
    } catch {
      tab?.close()
      setState({ kind: "error", message: "Could not reach cape just now. Try again.", retryable: true })
    }
  }

  return (
    <div className="grid grid-cols-1 gap-3">
      <button
        type="button"
        onClick={reserve}
        disabled={state.kind === "working"}
        className="btn btn-pop w-full sm:w-auto sm:justify-self-start"
      >
        {state.kind === "working" ? "Opening Leap Connect" : "Reserve your incentives"}
        <ArrowRight className="h-4 w-4" />
      </button>

      {state.kind === "opened" && (
        <p className="muted-water text-[0.8125rem]">
          Leap Connect opened in a new tab.{" "}
          <a href={state.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
            Open it again
          </a>
        </p>
      )}

      {state.kind === "error" && (
        <p className="muted-water flex gap-2 text-[0.8125rem] leading-snug" role="alert">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {state.message}
        </p>
      )}
    </div>
  )
}
