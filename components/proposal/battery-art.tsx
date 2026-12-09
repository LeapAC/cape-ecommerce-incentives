import type { BatteryArt as ArtKey } from "@/lib/proposal/batteries"
import { Plate } from "@/components/product-art"

/**
 * Battery plates, drawn in the same flat two-colour style as the storefront's
 * product plates so a proposal reads as cape's own document. Each one recolours
 * with the theme.
 */

const INK = "var(--ink)"
const SUN = "var(--sun)"
const CREAM = "var(--shell)"

const ART: Record<ArtKey, React.ReactNode> = {
  /* Slim wall slab with a light seam down the face and a status dot. */
  powerwall: (
    <>
      <rect x="150" y="70" width="112" height="250" rx="20" fill={INK} />
      <rect x="203" y="92" width="6" height="206" rx="3" fill={CREAM} opacity="0.28" />
      <circle cx="206" cy="120" r="8" fill={SUN} />
      <rect x="162" y="320" width="88" height="10" rx="5" fill={INK} opacity="0.6" />
      {/* backup gateway on the wall beside it */}
      <rect x="282" y="150" width="46" height="70" rx="10" fill={INK} opacity="0.8" />
      <rect x="292" y="164" width="26" height="12" rx="4" fill={CREAM} opacity="0.85" />
      <path d="M305 220v40c0 16-14 20-30 20h-13" stroke={INK} strokeWidth="7" fill="none" strokeLinecap="round" opacity="0.8" />
    </>
  ),

  /* Two stacked modules with fins, and the system controller beside them. */
  "iq-5p": (
    <>
      {[0, 1].map((i) => (
        <g key={i}>
          <rect x="120" y={118 + i * 104} width="150" height="92" rx="14" fill={INK} />
          {[0, 1, 2, 3].map((f) => (
            <rect
              key={f}
              x="136"
              y={132 + i * 104 + f * 16}
              width="86"
              height="6"
              rx="3"
              fill={CREAM}
              opacity="0.26"
            />
          ))}
          <circle cx="248" cy={164 + i * 104} r="7" fill={SUN} opacity={i === 0 ? 1 : 0.55} />
        </g>
      ))}
      <rect x="290" y="132" width="44" height="96" rx="10" fill={INK} opacity="0.78" />
      <rect x="299" y="146" width="26" height="24" rx="5" fill={CREAM} opacity="0.85" />
      <rect x="112" y="322" width="166" height="10" rx="5" fill={INK} opacity="0.6" />
    </>
  ),

  /* Floor-standing cabinet with a sun band, and the aGate on the wall. */
  apower: (
    <>
      <path d="M130 120a30 30 0 0 1 30-30h92a30 30 0 0 1 30 30v206H130Z" fill={INK} />
      <rect x="130" y="150" width="152" height="18" fill={SUN} opacity="0.9" />
      <rect x="152" y="196" width="108" height="8" rx="4" fill={CREAM} opacity="0.24" />
      <rect x="152" y="216" width="108" height="8" rx="4" fill={CREAM} opacity="0.24" />
      <rect x="120" y="322" width="172" height="12" rx="6" fill={INK} opacity="0.6" />
      <rect x="300" y="110" width="52" height="84" rx="12" fill={INK} opacity="0.8" />
      <circle cx="326" cy="140" r="11" fill="none" stroke={CREAM} strokeWidth="4" opacity="0.85" />
      <circle cx="326" cy="140" r="4" fill={SUN} />
    </>
  ),
}

export function BatteryArt({ art, className }: { art: ArtKey; className?: string }) {
  return (
    <div className={`relative overflow-hidden ${className ?? ""}`}>
      <Plate sun={{ x: 86, y: 108, r: 56 }}>{ART[art]}</Plate>
    </div>
  )
}
