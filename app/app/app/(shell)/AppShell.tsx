'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { SignOutButton } from '@clerk/nextjs'

const desktopNavItems = [
  { href: '/recipes',    label: 'My Recipes' },
  { href: '/references', label: 'References' },
  { href: '/pantry',     label: 'Pantry' },
  { href: '/shop',       label: 'Shop' },
  { href: '/catalog',    label: 'My Domain' },
  { href: '/profile',    label: 'Profile' },
]

function IconRecipes() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden="true">
      <rect x="4" y="3" width="14" height="16" rx="2" stroke="currentColor" strokeWidth="1.5"/>
      <path d="M8 8h6M8 12h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  )
}

function IconReferences() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden="true">
      <path d="M6 3h10a2 2 0 0 1 2 2v13l-5-3-5 3V5a2 2 0 0 1 2-2z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/>
    </svg>
  )
}

function IconPantry() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden="true">
      <path d="M8 3h6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
      <rect x="5" y="5" width="12" height="14" rx="2" stroke="currentColor" strokeWidth="1.5"/>
      <path d="M5 10h12" stroke="currentColor" strokeWidth="1.5"/>
    </svg>
  )
}

function IconShop() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden="true">
      <path d="M6 2L3 7v12a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V7l-3-5H6z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/>
      <path d="M3 7h16" stroke="currentColor" strokeWidth="1.5"/>
      <path d="M14 11a3 3 0 0 1-6 0" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  )
}

function IconProfile() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden="true">
      <circle cx="11" cy="8" r="4" stroke="currentColor" strokeWidth="1.5"/>
      <path d="M3 19c0-4 3.6-7 8-7s8 3 8 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  )
}

const mobileTabItems = [
  { href: '/recipes',    label: 'Recipes',    Icon: IconRecipes },
  { href: '/references', label: 'References', Icon: IconReferences },
  { href: '/pantry',     label: 'Pantry',     Icon: IconPantry },
  { href: '/shop',       label: 'Shop',       Icon: IconShop },
  { href: '/profile',    label: 'Profile',    Icon: IconProfile },
]

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()

  return (
    <div className="min-h-screen flex flex-col">
      <nav className="border-b border-line px-6 flex items-center" aria-label="Primary">
        <Link href="/recipes" className="py-3 text-sm font-semibold text-ink mr-4">
          Gourmise
        </Link>

        {/* Desktop nav */}
        <div className="hidden sm:flex items-center gap-6 flex-1">
          {desktopNavItems.map(item => {
            const active = pathname === item.href || pathname.startsWith(item.href + '/')
            return (
              <Link key={item.href} href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`py-3 text-sm border-b-2 -mb-px transition-colors ${
                  active
                    ? 'border-line-inverse text-ink font-medium'
                    : 'border-transparent text-ink-subtle hover:text-ink-secondary'
                }`}>
                {item.label}
              </Link>
            )
          })}
          <div className="ml-auto">
            <SignOutButton>
              <button className="text-sm text-ink-subtle hover:text-ink-secondary transition-colors">
                Sign out
              </button>
            </SignOutButton>
          </div>
        </div>
      </nav>

      {/* pb clears the fixed tab bar: h-16 content (4rem) + iOS home indicator safe area */}
      <main className="flex-1 pb-[calc(4rem+env(safe-area-inset-bottom))] sm:pb-0">{children}</main>

      {/* Mobile bottom tab bar — pb extends bg-surface into the iOS home indicator area */}
      <nav className="sm:hidden fixed bottom-0 inset-x-0 bg-surface border-t border-line pb-[env(safe-area-inset-bottom)]" aria-label="Main navigation">
        {/* h-16 pins content height to 4rem, matching the calc() in <main> above */}
        <div className="flex h-16">
          {mobileTabItems.map(({ href, label, Icon }) => {
            // Routes not in the mobile tab bar (e.g. /catalog) intentionally show no active tab —
            // they are desktop-only routes and the blank state is accurate.
            const active = pathname === href || pathname.startsWith(href + '/')
            return (
              <Link key={href} href={href}
                aria-current={active ? 'page' : undefined}
                className={`flex-1 flex flex-col items-center justify-center gap-0.5 text-[10px] leading-none transition-colors ${
                  active ? 'text-ink' : 'text-ink-muted'
                }`}>
                <Icon />
                {label}
              </Link>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
