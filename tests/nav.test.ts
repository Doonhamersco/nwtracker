import { describe, expect, it } from "vitest"
import {
  MORE_NAV_FOLDER,
  NAV_SECTIONS,
  SETTINGS_NAV_ITEM,
  isMoreNavActive,
  isNavItemActive,
  topLevelNavLabels,
} from "@/lib/nav"

describe("sidebar navigation structure", () => {
  it("keeps Trades, Accounts, Plan, and Reports out of the top-level sections", () => {
    const topLevelHrefs = NAV_SECTIONS.flatMap((section) => section.items.map((item) => item.href))
    const topLevelLabels = NAV_SECTIONS.flatMap((section) => section.items.map((item) => item.label))

    expect(topLevelHrefs).not.toContain("/trades")
    expect(topLevelHrefs).not.toContain("/assets")
    expect(topLevelHrefs).not.toContain("/plan")
    expect(topLevelHrefs).not.toContain("/reports")
    expect(topLevelLabels).not.toContain("Trades")
    expect(topLevelLabels).not.toContain("Accounts")
    expect(topLevelLabels).not.toContain("Plan")
    expect(topLevelLabels).not.toContain("Reports")
  })

  it("groups Trades, Accounts, Plan, and Reports inside the More folder", () => {
    expect(MORE_NAV_FOLDER.label).toBe("More")
    expect(MORE_NAV_FOLDER.items.map((item) => item.label)).toEqual([
      "Trades",
      "Accounts",
      "Plan",
      "Reports",
    ])
    expect(MORE_NAV_FOLDER.items.map((item) => item.href)).toEqual([
      "/trades",
      "/assets",
      "/plan",
      "/reports",
    ])
  })

  it("places More at the bottom of the section list", () => {
    expect(topLevelNavLabels()).toEqual([
      "Overview",
      "Fitness",
      "Assets",
      "Expenses",
      "Films",
      "Diaries",
      "Goals",
      "More",
    ])
    expect(SETTINGS_NAV_ITEM.label).toBe("Settings")
  })
})

describe("sidebar active routes", () => {
  it("treats nested paths as active for section items", () => {
    expect(isNavItemActive("/dashboard", "/dashboard")).toBe(true)
    expect(isNavItemActive("/dashboard/extra", "/dashboard")).toBe(false)
    expect(isNavItemActive("/finance/assets", "/finance/assets")).toBe(true)
    expect(isNavItemActive("/assets", "/finance/assets")).toBe(false)
    expect(isNavItemActive("/trades/abc", "/trades")).toBe(true)
  })

  it("marks the More folder active on Trades, Accounts, Plan, and Reports routes", () => {
    expect(isMoreNavActive("/trades")).toBe(true)
    expect(isMoreNavActive("/trades/abc")).toBe(true)
    expect(isMoreNavActive("/assets")).toBe(true)
    expect(isMoreNavActive("/plan")).toBe(true)
    expect(isMoreNavActive("/reports")).toBe(true)
    expect(isMoreNavActive("/dashboard")).toBe(false)
    expect(isMoreNavActive("/finance/assets")).toBe(false)
    expect(isMoreNavActive("/settings")).toBe(false)
  })
})
