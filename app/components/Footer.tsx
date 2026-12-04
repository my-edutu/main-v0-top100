"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Twitter, Instagram, Linkedin } from "lucide-react"
import AfricaFutureLeadersLogo from "./AfricaFutureLeadersLogo"
import NewsletterForm from "./NewsletterForm"

export default function Footer() {
  const pathname = usePathname()
  const isHomePage = pathname === "/"

  return (
    <footer className="mt-8 md:mt-12 border-t border-gray-200 bg-white py-6 md:py-12 text-gray-600">
      <div className="container mx-auto px-4">
        <section
          id={isHomePage ? "contact" : undefined}
          aria-labelledby="footer-newsletter-title"
          className="mb-8 grid scroll-mt-24 items-start gap-5 border-b border-gray-200 pb-8 md:mb-12 md:grid-cols-2 md:gap-12"
        >
          <div>
            <h2 id="footer-newsletter-title" className="text-2xl font-semibold text-gray-900">Stay in the loop</h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-gray-600">
              Get monthly highlights on awardees, opportunities, and events delivered straight to your inbox.
            </p>
          </div>
          <div className="space-y-3">
            <NewsletterForm />
            <p className="text-xs leading-relaxed text-gray-500">
              We respect your inbox. Expect one email per month with curated highlights and opportunities.
            </p>
          </div>
        </section>
        <div className="flex flex-col md:flex-row justify-between items-start gap-6 md:gap-12 mb-6 md:mb-12">
          <div className="flex flex-col items-start text-left">
            <Link href="/" aria-label="Africa Future Leaders home" className="mb-3 md:mb-6">
              <AfricaFutureLeadersLogo />
            </Link>
            <p className="text-sm md:text-base max-w-sm text-gray-500 leading-relaxed">
              Spotlighting undergraduates and young professionals building Africa's future.
            </p>
          </div>

          <div className="w-full md:w-auto grid grid-cols-2 sm:grid-cols-3 gap-x-6 md:gap-x-8 gap-y-5 md:gap-y-10">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-widest text-gray-900 mb-3 md:mb-5">Platform</h3>
              <ul className="space-y-2 md:space-y-3 text-sm">
                <li><Link href="/awardees" className="hover:text-orange-500 transition">Awardees</Link></li>
                <li><Link href="/interviews" className="hover:text-orange-500 transition">Impact Interviews</Link></li>
                <li><Link href="/blog" className="hover:text-orange-500 transition">Blog</Link></li>
                <li><Link href="/events" className="hover:text-orange-500 transition">Events</Link></li>
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase tracking-widest text-gray-900 mb-3 md:mb-5">Company</h3>
              <ul className="space-y-2 md:space-y-3 text-sm">
                <li><Link href="/careers" className="hover:text-orange-500 transition">Careers</Link></li>
                <li><Link href="/what-we-do" className="hover:text-orange-500 transition">What We Do</Link></li>
                <li><Link href="/impacts" className="hover:text-orange-500 transition">Impact reports</Link></li>
                <li><Link href="/faq" className="hover:text-orange-500 transition">FAQs</Link></li>
                <li><a href="mailto:partnership@top100afl.com" className="hover:text-orange-500 transition">Contact</a></li>
                <li><Link href="/partnership" className="hover:text-orange-500 transition">Partner</Link></li>
                <li><Link href="/legal" className="hover:text-orange-500 transition">Legal</Link></li>
              </ul>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <h3 className="text-xs font-bold uppercase tracking-widest text-gray-900 mb-3 md:mb-5">Follow</h3>
              <div className="flex gap-4">
                <a href="#" aria-label="Follow us on Instagram" className="inline-flex h-10 w-10 items-center justify-center text-gray-400 hover:text-orange-500 transition bg-gray-50 rounded-full hover:bg-orange-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"><Instagram className="h-5 w-5" aria-hidden="true" /></a>
                <a href="#" aria-label="Follow us on Twitter" className="inline-flex h-10 w-10 items-center justify-center text-gray-400 hover:text-orange-500 transition bg-gray-50 rounded-full hover:bg-orange-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"><Twitter className="h-5 w-5" aria-hidden="true" /></a>
                <a href="#" aria-label="Follow us on LinkedIn" className="inline-flex h-10 w-10 items-center justify-center text-gray-400 hover:text-orange-500 transition bg-gray-50 rounded-full hover:bg-orange-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"><Linkedin className="h-5 w-5" aria-hidden="true" /></a>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-4 md:pt-8 border-t border-gray-100 flex flex-col md:flex-row justify-between items-start md:items-center gap-3 md:gap-6">
          <p className="text-[0.65rem] md:text-xs text-gray-400">
            &copy; 2025 Top100 Africa Future Leaders. All rights reserved.
          </p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <Link href="/legal/terms" className="text-xs text-gray-400 hover:text-gray-600 transition">Terms of Use</Link>
            <Link href="/legal/privacy" className="text-xs text-gray-400 hover:text-gray-600 transition">Privacy &amp; Data Policy</Link>
            <Link href="/legal/cookies" className="text-xs text-gray-400 hover:text-gray-600 transition">Cookie Policy</Link>
            {isHomePage && (
              <Link href="/admin/login" className="text-xs text-gray-400 hover:text-gray-600 transition">Admin Login</Link>
            )}
          </div>
        </div>
      </div>
    </footer>
  )
}
