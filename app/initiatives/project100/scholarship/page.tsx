import Link from 'next/link';

import type { Metadata } from 'next';
import { ogMetadata } from '@/lib/og';
import { pageOg } from '@/lib/og-pages';

export const metadata: Metadata = {
  title: pageOg('/initiatives/project100/scholarship').title,
  description: 'Join a Project100 community or refer a child for school support.',
  ...ogMetadata(pageOg('/initiatives/project100/scholarship'), { url: '/initiatives/project100/scholarship' }),
};

export default function ScholarshipPage() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white py-4 sm:py-6">
      <div className="container mx-auto px-4">
        {/* Breadcrumbs */}
        <nav className="mb-4" aria-label="Breadcrumb">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs leading-5 text-gray-500">
            <Link href="/" className="hover:text-blue-600">Home</Link>
            <span>/</span>
            <Link href="/initiatives" className="hover:text-blue-600">Initiatives</Link>
            <span>/</span>
            <Link href="/initiatives/project100" className="hover:text-blue-600">Project100 Scholarship</Link>
            <span>/</span>
            <span className="text-gray-900">Scholarship Details</span>
          </div>
        </nav>

        <main>
          <section className="max-w-4xl mx-auto">
            <h1 className="text-4xl font-bold text-gray-900 mb-6">Project100 Scholarship Program</h1>
            
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-8 mb-12">
              <h2 className="text-2xl font-semibold text-gray-900 mb-4">About the Scholarship</h2>
              <p className="text-gray-700 mb-6">
                Local communities work together to help out-of-school children return to class. This campaign aims to support 1,000 children.
              </p>
              <h3 className="text-xl font-semibold text-gray-900 mb-3">How to join a group</h3>
              <ol className="list-decimal pl-6 space-y-2 mb-6 text-gray-700">
                <li>Enter your name and email. If someone invited you, open their personal link to use their referral code.</li>
                <li>Verify your email. Join your inviter’s community or choose a Nigerian state group or another country group.</li>
                <li>Meet your group, vote for a leader, and contribute what you can toward its school goal.</li>
              </ol>
              <h3 className="text-xl font-semibold text-gray-900 mb-3">Refer a child for support</h3>
              <p className="mb-6 text-gray-700">In your community, choose “Submit a candidate”. Confirm permission from the school, organisation, parent or guardian before sharing a child’s details with the review team.</p>
              <div className="flex flex-wrap gap-4">
                <Link href="/project100/join" className="bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 px-6 rounded-lg transition duration-300">
                  Join a Project100 community
                </Link>
                <a href="mailto:partnership@top100afl.com?subject=Project100%20Scholarship%20Inquiry&body=Hello%2C%0A%0AI%20would%20love%20to%20get%20more%20information%20on%20the%20Project100%20Scholarship%20plan.%0A%0AThank%20you." className="bg-gray-100 hover:bg-gray-200 text-gray-800 font-medium py-3 px-6 rounded-lg transition duration-300">
                  Contact Us
                </a>
              </div>
            </div>
            
            <section
              className="relative mb-12 overflow-hidden rounded-xl bg-yellow-500 p-8 text-white shadow-sm sm:p-10"
              style={{ backgroundImage: "linear-gradient(105deg, rgba(120, 53, 15, 0.96), rgba(234, 138, 12, 0.72)), url('/project100-out-of-school-youth.png')", backgroundPosition: 'center', backgroundSize: 'cover' }}
              aria-labelledby="sponsor-project100-heading"
            >
              <div className="relative max-w-2xl">
                <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-yellow-100">Project100 partners</p>
                <h3 id="sponsor-project100-heading" className="mb-3 text-2xl font-semibold sm:text-3xl">Help a student move forward</h3>
                <p className="mb-6 max-w-xl text-base leading-7 text-white/90">
                  Sponsor a student&apos;s educational journey and help provide tuition, learning materials, and mentorship.
                </p>
                <Link href="/partnership" className="inline-flex items-center rounded-lg bg-white px-6 py-3 font-semibold text-orange-700 transition hover:bg-yellow-50">
                  Become a sponsor <span aria-hidden="true" className="ml-2">→</span>
                </Link>
              </div>
            </section>
            
            <div className="bg-blue-50 border border-blue-100 rounded-xl p-6 text-center">
              <h3 className="text-xl font-semibold text-blue-900 mb-2">Have Questions?</h3>
              <p className="text-blue-800 mb-4">
                Our team is here to help you navigate the scholarship process.
              </p>
              <a href="mailto:partnership@top100afl.com?subject=Project100%20Scholarship%20Support&body=Hello%2C%0A%0AI%20would%20love%20to%20get%20more%20information%20on%20the%20Project100%20Scholarship%20plan.%0A%0AThank%20you." className="inline-block bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-6 rounded-lg transition duration-300">
                Contact Support
              </a>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
