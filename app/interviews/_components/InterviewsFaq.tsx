import { interviewFaqs } from "@/lib/faq/directory"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'

export default function InterviewsFaq() {
  return (
    <section>
      <h2 className="text-2xl font-bold text-slate-900">Questions, answered</h2>
      <Accordion type="single" collapsible className="mt-6">
        {interviewFaqs.map((faq) => (
          <AccordionItem key={faq.question} value={faq.question} className="border-orange-100">
            <AccordionTrigger className="text-left text-base font-semibold text-slate-900 hover:text-orange-700">
              {faq.question}
            </AccordionTrigger>
            <AccordionContent className="text-sm leading-relaxed text-slate-600">
              {faq.answer}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  )
}
