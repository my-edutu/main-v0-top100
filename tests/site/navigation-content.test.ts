import { describe, expect, it } from "vitest"
import { PRIMARY_NAV_ITEMS } from "@/lib/site-navigation"

describe("public navigation", () => {
  it("promotes impact and programs without Get Started", () => {
    expect(PRIMARY_NAV_ITEMS).toEqual([
      { label: "Home", href: "/" },
      { label: "What We Do", href: "/what-we-do" },
      { label: "Impact", href: "/impacts" },
      { label: "Programs", href: "/initiatives" },
      { label: "Awardees", href: "/awardees" },
      { label: "Events", href: "/events" },
    ])
    expect(PRIMARY_NAV_ITEMS.some(({ label }) => label === ("Get Started" as string))).toBe(false)
  })
})
