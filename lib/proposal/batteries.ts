/**
 * Battery models a proposal can quote.
 *
 * Each `leapDeviceId` is a production Leap catalog UUID, read on 2026-12-09
 * from `GET /beta/incentives/devices/search?category=solar_storage`. Catalog
 * ids are minted per environment, so a staging id would 422 against prod.
 * Capacity and power come from the same catalog rows.
 *
 * Pure data with no imports, so the builder (a client component) and
 * `node --test` can both load it. Prices are not here: they are server-side
 * assumptions in `assumptions.ts`.
 */

export type BatteryKey = "powerwall-3" | "iq-battery-5p" | "apower-2"

export type BatteryArt = "powerwall" | "iq-5p" | "apower"

export interface Battery {
  key: BatteryKey
  manufacturer: string
  model: string
  /** Production Leap catalog device UUID. */
  leapDeviceId: string
  /** Usable energy per unit, kWh. */
  capacityKwh: number
  /** Continuous power per unit, kW. */
  powerKw: number
  /** Most units one home can take in this proposal. */
  maxUnits: number
  art: BatteryArt
  blurb: string
}

export const BATTERIES: readonly Battery[] = [
  {
    key: "powerwall-3",
    manufacturer: "Tesla",
    model: "Powerwall 3",
    // Catalog row "1707000-##-#": 13.5 kWh, 11.5 kW.
    leapDeviceId: "ff621adc-54f8-4476-9e38-3455d503f06d",
    capacityKwh: 13.5,
    powerKw: 11.5,
    maxUnits: 4,
    art: "powerwall",
    blurb:
      "An all-in-one battery with a built-in inverter. One unit backs up the essentials and starts heavy loads such as a well pump or central air.",
  },
  {
    key: "iq-battery-5p",
    manufacturer: "Enphase",
    model: "IQ Battery 5P",
    // Catalog row "IQBattery-5P-1P-NA": 5.0 kWh, 3.84 kW.
    leapDeviceId: "518f5112-ee30-4e51-a7d9-3952c1302d36",
    capacityKwh: 5,
    powerKw: 3.84,
    maxUnits: 4,
    art: "iq-5p",
    blurb:
      "A modular battery that stacks in 5 kWh steps, so the system grows with the home. Each unit carries its own microinverters.",
  },
  {
    key: "apower-2",
    manufacturer: "FranklinWH",
    model: "aPower 2",
    // Catalog row "APOWER 2": 15 kWh usable, 10 kW continuous.
    leapDeviceId: "7797e379-e5a1-4bb6-9b6c-5322e086dca9",
    capacityKwh: 15,
    powerKw: 10,
    maxUnits: 4,
    art: "apower",
    blurb:
      "A whole-home battery with the most storage per unit here. The aGate controller switches the home to backup in under a second.",
  },
]

export const DEFAULT_BATTERY: BatteryKey = "powerwall-3"

export function getBattery(key: unknown): Battery | null {
  return BATTERIES.find((b) => b.key === key) ?? null
}

export function batteryName(b: Battery): string {
  return `${b.manufacturer} ${b.model}`
}
