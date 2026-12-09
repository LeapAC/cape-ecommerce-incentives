/**
 * One-click examples for the proposal builder.
 *
 * Each address was checked against the production lookup on 2026-12-09 with
 * `create_application: false`, and each returned both one-time and per-year
 * money for its battery. Customer names are fictional.
 */

import type { BatteryKey } from "./batteries.ts"
import type { PostalAddress } from "../incentives/location.ts"

export interface ProposalPreset {
  id: string
  label: string
  customerName: string
  address: PostalAddress
  battery: BatteryKey
  quantity: number
}

export const PRESETS: readonly ProposalPreset[] = [
  {
    id: "hartford",
    label: "Hartford, CT · Eversource",
    customerName: "Jordan Alvarez",
    address: {
      address_line_1: "240 Farmington Ave",
      address_line_2: "",
      city: "Hartford",
      state: "CT",
      zip_code: "06105",
      country_code: "US",
    },
    battery: "powerwall-3",
    quantity: 1,
  },
  {
    id: "san-diego",
    label: "San Diego, CA · SDG&E",
    customerName: "Priya Raman",
    address: {
      address_line_1: "3850 Park Blvd",
      address_line_2: "",
      city: "San Diego",
      state: "CA",
      zip_code: "92103",
      country_code: "US",
    },
    battery: "apower-2",
    quantity: 1,
  },
  {
    id: "boston",
    label: "Boston, MA · Eversource",
    customerName: "Sam Okafor",
    address: {
      address_line_1: "25 Beacon St",
      address_line_2: "",
      city: "Boston",
      state: "MA",
      zip_code: "02108",
      country_code: "US",
    },
    battery: "iq-battery-5p",
    quantity: 2,
  },
  {
    id: "baltimore",
    label: "Baltimore, MD · BGE",
    customerName: "Dana Whitfield",
    address: {
      address_line_1: "4900 Queensberry Ave",
      address_line_2: "",
      city: "Baltimore",
      state: "MD",
      zip_code: "21215",
      country_code: "US",
    },
    battery: "powerwall-3",
    quantity: 1,
  },
]

export const DEFAULT_PRESET = PRESETS[0]
