/** Shown while the server checks incentives for the proposal's address. */
export default function Loading() {
  return (
    <div className="mx-auto max-w-[72rem] px-4 pt-28 pb-20 sm:px-8">
      <p className="label text-muted">Battery proposal</p>
      <p className="display mt-4 text-[clamp(2.2rem,6vw,3.6rem)]">Checking incentives for this address…</p>
      <div className="mt-10 grid grid-cols-1 gap-5 lg:grid-cols-2" aria-hidden>
        {[0, 1].map((i) => (
          <div key={i} className="card h-64" style={{ background: "var(--shell-sunk)" }} />
        ))}
      </div>
    </div>
  )
}
