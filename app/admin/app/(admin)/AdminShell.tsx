'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { SignOutButton } from '@clerk/nextjs'

const navItems = [
  { href: '/waitlist', label: 'Waitlist' },
  { href: '/chefs', label: 'Chefs' },
  { href: '/catalog', label: 'Catalog' },
  { href: '/api-docs', label: 'API Docs' },
]

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()

  return (
    <div className="min-h-screen">
      <nav className="border-b border-line px-8 flex gap-6 items-center">
        <span className="py-3 text-sm font-semibold text-ink mr-4">Admin</span>
        {navItems.map(item => {
          const active = pathname.startsWith(item.href)
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`py-3 text-sm border-b-2 -mb-px transition-colors ${
                active
                  ? 'border-line-inverse text-ink font-medium'
                  : 'border-transparent text-ink-subtle hover:text-ink-secondary'
              }`}
            >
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
      </nav>
      {children}
    </div>
  )
}
