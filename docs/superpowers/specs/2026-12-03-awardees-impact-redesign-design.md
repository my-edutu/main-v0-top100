# Awardees Impact Redesign

## Intent

Make the awardees archive feel like an impact platform rather than a profile catalogue. The page should foreground the collective change represented by Africa Future Leaders, then make it easy to discover individual leaders and invite institutions to participate.

## Goals

- Replace the top “Leaders to discover” suggestion panel with a strong editorial hero.
- Use the restrained, story-first hierarchy associated with Mastercard Foundation impact pages: large purposeful typography, generous space, human-centred language, and clear evidence of scale.
- Keep the directory functional and visually prominent without redesigning its search or data behaviour.
- Add a closing CTA that directs organisations to `/partnership`.
- Preserve responsive behaviour, keyboard focus states, and reduced-motion support.

## Non-goals

- No changes to awardee data, filtering, pagination, Supabase queries, or profile cards.
- No attempt to copy Mastercard Foundation branding, typography, or exact layouts.
- No changes to the global header, footer, or newsletter.

## Approach

Three approaches were considered:

1. **Editorial impact hero — selected.** A type-led hero with an impact framing line and compact proof points, followed by the directory and a partnership CTA. This best matches the requested institutional impact tone while staying native to Top100.
2. **Story-led hero.** One featured leader and portrait. Strong storytelling, but it would replace one suggestion pattern with another and over-emphasise a single profile.
3. **Minimal manifesto hero.** Oversized typography only. Visually clean, but it would lack the evidence and scale cues implied by an impact-led page.

## Design

- The hero becomes a full-width editorial composition on a warm off-white field.
- The headline focuses on collective leadership and measurable change rather than discovery suggestions.
- A compact impact row communicates continental reach, cohort scale, and the programme’s 2030 ambition using only defensible labels already present in the product narrative.
- The directory begins with a short editorial introduction and retains the existing search, filters, cards, and pagination.
- After the directory links, a high-contrast orange/ink CTA reads “Invest in Africa’s next generation of leaders” with a `Partner with Top100` action linking to `/partnership`.
- Mobile layouts stack the hero and proof points, maintain readable line lengths, and keep CTA actions at least 44px tall.

## Constraints

- Work inside the existing `AwardeesPageClient.tsx` and `awardees.css` structure.
- Reuse the project’s existing `Link` and Lucide icon dependencies.
- Avoid inventing live metrics that are not already available to this component.
- Preserve embedded awardee-directory behaviour by rendering the hero and CTA only on the full page.

