"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import {
  LayoutDashboard,
  Dumbbell,
  Wallet,
  Gem,
  ReceiptPoundSterling,
  CreditCard,
  Film,
  Clapperboard,
  Target,
  BarChart2,
  Compass,
  Settings,
  Folder,
  ChevronDown,
  X,
} from "lucide-react"
import { useSession } from "next-auth/react"
import SignOutButton from "./SignOutButton"
import { BrandMark } from "./BrandMark"
import { useProfileOptional } from "./ProfileProvider"
import { DATE_OF_BIRTH } from "@/lib/constants"
import {
  MORE_NAV_FOLDER,
  NAV_SECTIONS,
  isMoreNavActive,
  isNavItemActive,
} from "@/lib/nav"

const DOB = new Date(DATE_OF_BIRTH)

const NAV_ICONS = {
  "/dashboard": LayoutDashboard,
  "/fitness": Dumbbell,
  "/finance/assets": Gem,
  "/spending": ReceiptPoundSterling,
  "/expenses": CreditCard,
  "/films": Clapperboard,
  "/diaries": Film,
  "/goals": Target,
  "/assets": Wallet,
  "/plan": Compass,
  "/reports": BarChart2,
} as const

function getCurrentAge(): number {
  const today = new Date()
  let age = today.getFullYear() - DOB.getFullYear()
  const hasBirthdayPassedThisYear =
    today.getMonth() > DOB.getMonth() ||
    (today.getMonth() === DOB.getMonth() && today.getDate() >= DOB.getDate())
  if (!hasBirthdayPassedThisYear) age -= 1
  return age
}

function initialsFrom(email: string | null | undefined) {
  if (!email) return "T"
  const name = email.split("@")[0] ?? "T"
  return name.slice(0, 2).toUpperCase()
}

function navItemClass(isActive: boolean) {
  return `flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${
    isActive ? "bg-accent/10 text-accent" : "text-muted hover:bg-bg-hover hover:text-text"
  }`
}

function NavLink({
  href,
  label,
  pathname,
  onClose,
  indented = false,
}: {
  href: string
  label: string
  pathname: string
  onClose?: () => void
  indented?: boolean
}) {
  const Icon = NAV_ICONS[href as keyof typeof NAV_ICONS]
  const isActive = isNavItemActive(pathname, href)

  return (
    <Link
      href={href}
      onClick={onClose}
      className={`${navItemClass(isActive)} ${indented ? "pl-9" : ""}`}
    >
      {Icon ? <Icon size={16} className={isActive ? "text-accent" : ""} /> : null}
      {label}
    </Link>
  )
}

export default function NavSidebar({ onClose }: { onClose?: () => void }) {
  const pathname = usePathname()
  const { data: session } = useSession()
  const profile = useProfileOptional()
  const email = session?.user?.email ?? null
  const displayName = session?.user?.name ?? email?.split("@")[0] ?? "You"
  const moreActive = isMoreNavActive(pathname)
  const [moreOpen, setMoreOpen] = useState(moreActive)
  const [navPath, setNavPath] = useState(pathname)
  const moreFolderRef = useRef<HTMLDivElement>(null)

  if (pathname !== navPath) {
    setNavPath(pathname)
    setMoreOpen(moreActive)
  }

  useEffect(() => {
    if (!moreOpen) return
    const timeoutId = window.setTimeout(() => {
      moreFolderRef.current?.scrollIntoView({ block: "end", behavior: "smooth" })
    }, 220)
    return () => window.clearTimeout(timeoutId)
  }, [moreOpen])

  return (
    <aside className="flex h-full w-full flex-col bg-bg-card pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <div className="flex items-center justify-between px-5 py-6">
        <BrandMark />
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-muted hover:bg-bg-card hover:text-text md:hidden"
          >
            <X size={18} />
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2">
        {NAV_SECTIONS.map((section) => (
          <div key={section.label ?? section.items[0]?.href ?? "start"} className="pb-2">
            {section.label && (
              <p className="px-3 pb-1 pt-3 text-[10px] font-medium uppercase tracking-[0.18em] text-muted">
                {section.label}
              </p>
            )}
            <div className="space-y-0.5">
              {section.items.map(({ href, label }) => (
                <NavLink
                  key={href}
                  href={href}
                  label={label}
                  pathname={pathname}
                  onClose={onClose}
                />
              ))}
            </div>
          </div>
        ))}

        <div ref={moreFolderRef} className="pb-2">
          <button
            type="button"
            onClick={() => setMoreOpen((open) => !open)}
            aria-expanded={moreOpen}
            aria-controls="sidebar-more-folder"
            className={`${navItemClass(moreActive)} w-full`}
          >
            <Folder size={16} className={moreActive ? "text-accent" : ""} />
            <span className="flex-1 text-left">More</span>
            <ChevronDown
              size={16}
              className={`shrink-0 transition-transform duration-200 ${moreOpen ? "rotate-180" : ""}`}
            />
          </button>
          <div
            id="sidebar-more-folder"
            className={`grid transition-[grid-template-rows] duration-200 ease-out ${
              moreOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
            }`}
          >
            <div className="overflow-hidden" inert={!moreOpen} aria-hidden={!moreOpen}>
              <div className="mt-0.5 space-y-0.5">
                {MORE_NAV_FOLDER.items.map(({ href, label }) => (
                  <NavLink
                    key={href}
                    href={href}
                    label={label}
                    pathname={pathname}
                    onClose={onClose}
                    indented
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </nav>

      <div className="space-y-1 px-3 pb-3">
        <Link
          href="/settings"
          onClick={onClose}
          className={navItemClass(pathname.startsWith("/settings"))}
        >
          <Settings size={16} className={pathname.startsWith("/settings") ? "text-accent" : ""} />
          Settings
        </Link>
        <SignOutButton />
        <Link
          href="/settings?tab=profile"
          onClick={onClose}
          className="mt-2 flex items-center gap-3 rounded-2xl bg-bg-base px-3 py-3 transition-colors hover:bg-bg-hover"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent/15 font-display text-xs text-accent">
            {profile?.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={profile.avatarUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              initialsFrom(email)
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm text-text">{displayName}</p>
            <p className="text-xs text-accent">Age {getCurrentAge()}</p>
          </div>
        </Link>
      </div>
    </aside>
  )
}
