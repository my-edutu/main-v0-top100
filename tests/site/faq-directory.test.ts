import { describe, expect, it } from "vitest"
import {
  applicationFaqs, awardPaymentFaqs, employerFaqs, faqGroups,
  interviewFaqs, project100Faqs, summitFaqs,
} from "@/lib/faq/directory"

describe("FAQ directory", () => {
  const questions = faqGroups.flatMap(group => group.items)

  it("includes every question shown on a programme or award page", () => {
    const ids = new Set(questions.map(question => question.id))
    const sources = [applicationFaqs, awardPaymentFaqs, employerFaqs, interviewFaqs, project100Faqs, summitFaqs]
    for (const source of sources) {
      for (const question of source) expect(ids.has(question.id), question.question).toBe(true)
    }
  })

  it("gives each topic and answer a unique address that can be shared", () => {
    const anchors = [...faqGroups, ...questions].map(entry => entry.id)
    expect(new Set(anchors).size).toBe(anchors.length)
    for (const anchor of anchors) expect(anchor).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  })
})
