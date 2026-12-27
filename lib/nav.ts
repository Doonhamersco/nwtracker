export type NavItem = {
  href: string
  label: string
}

export type NavSection = {
  label?: string
  items: NavItem[]
}

export const NAV_SECTIONS: NavSection[] = [
  {
    items: [
      { href: "/dashboard", label: "Overview" },
      { href: "/fitness", label: "Fitness" },
    ],
  },
  {
    label: "Finance",
    items: [
      { href: "/finance/assets", label: "Assets" },
      { href: "/spending", label: "Spending" },
      { href: "/expenses", label: "Expenses" },
    ],
  },
  {
    items: [
      { href: "/films", label: "Films" },
      { href: "/diaries", label: "Diaries" },
      { href: "/goals", label: "Goals" },
    ],
  },
]

export const MORE_NAV_FOLDER = {
  label: "More",
  items: [
    { href: "/assets", label: "Accounts" },
    { href: "/plan", label: "Plan" },
    { href: "/reports", label: "Reports" },
  ],
} as const

export const SETTINGS_NAV_ITEM: NavItem = { href: "/settings", label: "Settings" }

export function isNavItemActive(pathname: string, href: string): boolean {
  return pathname === href || (href !== "/dashboard" && pathname.startsWith(href))
}

export function isMoreNavActive(pathname: string): boolean {
  return MORE_NAV_FOLDER.items.some((item) => isNavItemActive(pathname, item.href))
}

export function topLevelNavLabels(): string[] {
  return [
    ...NAV_SECTIONS.flatMap((section) => section.items.map((item) => item.label)),
    MORE_NAV_FOLDER.label,
  ]
}
