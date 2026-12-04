"use client"

import { useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { ChevronDown, Menu } from "lucide-react"

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { PRIMARY_NAV_ITEMS } from "@/lib/site-navigation"
import { cn } from "@/lib/utils"
import AfricaFutureLeadersLogo from "./AfricaFutureLeadersLogo"
import styles from "./site-header.module.css"

type NavItem = {
  label: string
  href: string
}

type NavGroup = {
  label: string
  items: NavItem[]
}

const summitItems: NavItem[] = [
  {
    label: "2024 Archive",
    href: "/initiatives/summit/2024",
  },
  {
    label: "2025 Summit",
    href: "/initiatives/summit/2025",
  },
  {
    label: "2026 Summit",
    href: "/afl2026",
  },
]

const magazineItems: NavItem[] = [
  {
    label: "Impact Interviews",
    href: "/interviews",
  },
  {
    label: "2024 Edition",
    href: "/magazine/africa future leaders magazine 2024",
  },
  {
    label: "2025 Edition",
    href: "/magazine/afl2025",
  },
  {
    label: "All Editions",
    href: "/magazine",
  },
]

const partnerItems: NavItem[] = [
  {
    label: "Become a Partner",
    href: "/partnership",
  },
  {
    label: "Join the Network",
    href: "/join",
  },
  {
    label: "Contact Us",
    href: "/#contact",
  },
]

const utilityLinks: NavItem[] = [
  { label: "Careers", href: "/careers" },
  { label: "About Top100", href: "/africa-future-leaders" },
  { label: "News", href: "/blog" },
  { label: "FAQs", href: "/faq" },
  { label: "Sign in", href: "/login" },
]

const isActivePath = (pathname: string, href: string) => {
  if (href === "/") {
    return pathname === "/"
  }

  return pathname === href || pathname.startsWith(`${href}/`)
}

const groupHasActiveItem = (pathname: string, items: NavItem[]) =>
  items.some((item) => isActivePath(pathname, item.href))

function DesktopLink({ label, href, pathname }: { label: string; href: string; pathname: string }) {
  const active = isActivePath(pathname, href)

  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={styles.navItem}
    >
      {label}
    </Link>
  )
}

function DesktopDropdown({
  group,
  pathname,
}: {
  group: NavGroup
  pathname: string
}) {
  const active = groupHasActiveItem(pathname, group.items)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn("group", styles.navItem)}
          data-active={active || undefined}
        >
          {group.label}
          <ChevronDown
            className={cn(
              "h-4 w-4 transition-transform duration-200 group-data-[state=open]:rotate-180",
              "text-current",
            )}
          />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        sideOffset={10}
        className="w-52 rounded-[22px] border border-orange-100 bg-white/95 p-1 shadow-[0_20px_45px_-24px_rgba(15,23,42,0.35)] backdrop-blur-md"
      >
        {group.items.map((item) => (
          <DropdownMenuItem key={item.href} asChild className="rounded-xl px-0 py-0 focus:bg-orange-50">
            <Link href={item.href} className="flex w-full items-center rounded-xl px-3 py-2.5 text-sm font-medium text-slate-900">
              <span>{item.label}</span>
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function MobileLink({
  label,
  href,
  pathname,
  onNavigate,
}: {
  label: string
  href: string
  pathname: string
  onNavigate: () => void
}) {
  const active = isActivePath(pathname, href)

  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "block rounded-xl px-4 py-3 text-base font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2",
        active ? "bg-orange-100 text-orange-700" : "text-slate-800 hover:bg-orange-50 hover:text-orange-700",
      )}
    >
      {label}
    </Link>
  )
}

function MobileAccordionGroup({
  group,
  pathname,
  onNavigate,
}: {
  group: NavGroup
  pathname: string
  onNavigate: () => void
}) {
  const active = groupHasActiveItem(pathname, group.items)

  return (
    <AccordionItem value={group.label.toLowerCase()}>
      <AccordionTrigger
        className={cn(
          "px-4 py-4 text-base font-medium no-underline hover:no-underline",
          active ? "text-orange-700" : "text-slate-900",
        )}
      >
        {group.label}
      </AccordionTrigger>
      <AccordionContent className="px-2">
        <div className="space-y-1">
          {group.items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className="block rounded-xl px-4 py-3 transition-colors hover:bg-orange-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
            >
              <div className="text-sm font-medium text-slate-900">{item.label}</div>
            </Link>
          ))}
        </div>
      </AccordionContent>
    </AccordionItem>
  )
}

const navGroups: NavGroup[] = [
  { label: "Summit", items: summitItems },
  { label: "Magazine", items: magazineItems },
  { label: "Partner", items: partnerItems },
]

export default function Header() {
  const [isSheetOpen, setIsSheetOpen] = useState(false)
  const pathname = usePathname()

  const closeSheet = () => setIsSheetOpen(false)

  return (
    <header className={styles.header}>
      <nav aria-label="Utility navigation" className={styles.utility}>
        {utilityLinks.map(item => (
          <Link key={item.href} href={item.href} aria-current={pathname === item.href ? "page" : undefined}>{item.label}</Link>
        ))}
      </nav>
      <div className={styles.bar}>
        <div className="flex min-w-0 items-center">
          <Link href="/" aria-label="Africa Future Leaders home" className="flex min-h-12 shrink-0 items-center">
            <AfricaFutureLeadersLogo />
          </Link>

          <nav aria-label="Primary navigation" className="hidden min-w-0 flex-1 items-center justify-center gap-1 lg:flex">
            {PRIMARY_NAV_ITEMS.map((item) => (
              <DesktopLink key={item.href} {...item} pathname={pathname} />
            ))}

            {navGroups.map((group) => (
              <DesktopDropdown key={group.label} group={group} pathname={pathname} />
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <div className="lg:hidden">
            <Sheet open={isSheetOpen} onOpenChange={setIsSheetOpen}>
              <SheetTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className={styles.menuButton}
                  aria-label="Open site navigation"
                >
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-[min(100%,380px)] border-slate-200 bg-white p-0 text-slate-950">
                <SheetTitle className="sr-only">Site Navigation</SheetTitle>
                <SheetDescription className="sr-only">
                  Browse the Top100 Africa Future Leaders website sections.
                </SheetDescription>
                <div className="flex h-full flex-col">
                  <div className="border-b border-slate-200 bg-white px-5 py-5">
                    <AfricaFutureLeadersLogo />
                  </div>

                  <div className="flex-1 overflow-y-auto px-3 py-4">
                    <div className="space-y-2">
                      {PRIMARY_NAV_ITEMS.map((item) => (
                        <MobileLink key={item.href} {...item} pathname={pathname} onNavigate={closeSheet} />
                      ))}

                      {utilityLinks.map(item => (
                        <MobileLink key={item.href} {...item} pathname={pathname} onNavigate={closeSheet} />
                      ))}
                      <Accordion type="multiple" className="w-full">
                        {navGroups.map((group) => (
                          <MobileAccordionGroup
                            key={group.label}
                            group={group}
                            pathname={pathname}
                            onNavigate={closeSheet}
                          />
                        ))}
                      </Accordion>

                      <div className="mt-5 border-t border-orange-100 pt-5">
                        <Link
                          href="/signup"
                          onClick={closeSheet}
                          className="block rounded-2xl bg-orange-600 px-4 py-4 text-center text-sm font-semibold text-white shadow-sm transition hover:bg-orange-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 focus-visible:ring-offset-2"
                        >
                          New awardee? Sign up
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </div>
    </header>
  )
}
