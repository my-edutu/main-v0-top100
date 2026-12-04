import Link from 'next/link'
import { faqGroups } from '@/lib/faq/directory'
import { Button } from '@/components/ui/button'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'

export default function FAQSection() {
  const displayedFaqs = faqGroups[0].items.slice(0, 4)

  return (
    <section id="faq" className="py-8">
      <div className="container space-y-6 sm:space-y-8">
        <div className="space-y-3">
          <h2 className="text-3xl sm:text-4xl font-semibold">Frequently asked questions</h2>
          <p className="text-sm sm:text-base md:text-lg text-slate-900">
            Answers for nominees, partners, and community members curious about the journey ahead.
          </p>
        </div>
        <Accordion type="single" collapsible className="space-y-5">
          {displayedFaqs.map((faq, index) => (
            <AccordionItem
              key={faq.question}
              value={`faq-${index}`}
              className="overflow-hidden rounded-lg border border-border/60 bg-card/95 shadow-sm transition-all hover:border-primary/60 data-[state=open]:border-primary/60"
            >
              <AccordionTrigger className="px-4 py-3 text-left text-base sm:text-lg md:text-xl font-semibold hover:text-primary data-[state=open]:text-primary transition-colors font-sans leading-relaxed tracking-wide">
                {faq.question}
              </AccordionTrigger>
              <AccordionContent className="px-4 pb-4 text-base sm:text-lg md:text-xl text-slate-900 leading-relaxed tracking-wide">
                {faq.answer}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>

        <div className="flex justify-center pt-4">
          <Button asChild variant="outline" className="bg-white hover:bg-gray-50 text-black border-2 border-gray-200 hover:border-gray-300 shadow-sm">
            <Link href="/faq">View all FAQs</Link>
          </Button>
        </div>
      </div>
    </section>
  )
}
