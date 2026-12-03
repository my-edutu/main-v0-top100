# Awardees Impact Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the awardees suggestion panel with an editorial impact hero and add a closing partnership CTA while preserving all directory behaviour.

**Architecture:** Keep the feature inside the existing awardees client component because the proof points derive from the awardee collection already held there. Add semantic hero and CTA sections around the unchanged directory, then replace the old spotlight CSS with a responsive editorial layout. Pin the public-page and embedded-page variants with server-rendered markup tests.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, global route CSS, `next/link`, Lucide React, Vitest, React DOM server rendering

**Spec:** `docs/superpowers/specs/2026-12-03-awardees-impact-redesign-design.md`

## Global Constraints

- Preserve awardee data, filtering, pagination, Supabase queries, profile cards, and embedded-directory behaviour.
- Render the hero and closing CTA only when `embedded === false`.
- Reuse the existing `Link` and Lucide dependencies; add no packages.
- Do not copy Mastercard Foundation branding, typography, or exact layouts.
- Do not invent live metrics; derive leader and country totals from `getDiscoverySummary(initialPeople)` and label the established goal as `10,000 leaders by 2030`.
- Keep keyboard focus states, reduced-motion handling, responsive layouts, and 44px minimum CTA targets.

## Review Focus

- Empty `initialPeople`: hero renders `0` leaders and `0` countries without crashing; pinned in Task 1 markup tests.
- A filtered archive URL: proof points remain based on the full supplied directory rather than the selected cohort; pinned in Task 1 markup tests.
- Embedded directory mode: hero and partnership CTA are both omitted; pinned in Task 1 markup tests.
- Mobile widths: headline, proof points, and CTA stack without horizontal overflow and the action remains at least 44px tall; pinned in Task 2 browser verification.
- Reduced motion and keyboard navigation: no required animation and visible focus remains on interactive elements; pinned in Task 2 CSS inspection and browser verification.

---

### Task 1: Impact framing markup and regression tests

**Files:**
- Modify: `app/awardees/AwardeesPageClient.tsx:1-380`
- Create: `tests/site/awardees-impact-page.test.tsx`

**Interfaces:**
- Consumes: `AwardeesPageClient({ initialPeople, initialSearchParams, embedded })` and `getDiscoverySummary(people)`.
- Produces: full-page `.impact-hero`, `.impact-proof-grid`, `.directory-intro`, and `.awardees-partnership-cta` markup; no new exported API.

- [ ] **Step 1: Write failing full-page markup tests**

Create `tests/site/awardees-impact-page.test.tsx` using the navigation and Supabase mocks from `tests/seo/directory-links.test.tsx`. Render `AwardeesPageClient` with three awardees spanning two countries and assert:

- The markup contains `Leadership that moves Africa forward.`.
- It contains `3` beside `Recognised leaders`, `2` beside `Countries represented`, and `10,000` beside `Leaders by 2030`.
- It contains `href="/partnership"` and `Partner with Top100`.
- It contains the directory heading and profile links.
- It does not contain `Leaders to discover` or `.discovery-spotlight` copy.

- [ ] **Step 2: Write failing variant and edge-case tests**

In the same file, add assertions that:

- Passing `initialSearchParams={{ year: '2026' }}` still reports totals from all supplied awardees.
- Passing `embedded` omits the impact headline, proof points, and partnership CTA while retaining `Awardees` and profile links.
- Passing an empty awardee array renders `0` for both derived metrics and does not throw.

- [ ] **Step 3: Run the focused test and verify failure**

Run: `npx vitest run tests/site/awardees-impact-page.test.tsx`

Expected: FAIL because the impact hero and CTA copy do not exist yet.

- [ ] **Step 4: Replace the suggestion block with semantic impact framing**

In `AwardeesPageClient.tsx`:

- Remove the `highlights` memo and old `discovery-spotlight` portrait markup.
- Add an `impactSummary` memo derived from the full `people` array.
- Replace `.discovery-bento` with a full-page-only `<section className="impact-hero" aria-labelledby="awardees-impact-title">`.
- Use eyebrow copy `AFRICA FUTURE LEADERS`, heading `Leadership that moves Africa forward.`, and body copy `Meet the young people turning ambition into action — across communities, industries, and borders.`.
- Render three proof points: `impactSummary.leaders / Recognised leaders`, `impactSummary.countries.length / Countries represented`, and `10,000 / Leaders by 2030`.
- Extend `.directory-title-row` into `.directory-intro` with the existing heading and the sentence `Explore a generation of leaders creating practical change across Africa.` on the full page only.
- After both directory navigation blocks, add a full-page-only `<section className="awardees-partnership-cta" aria-labelledby="awardees-partnership-title">` with eyebrow `CREATE IMPACT TOGETHER`, heading `Invest in Africa’s next generation of leaders.`, supporting partnership copy, and a `Link` to `/partnership` labelled `Partner with Top100` with an `ArrowUpRight` icon.

- [ ] **Step 5: Run focused awardee tests**

Run: `npx vitest run tests/site/awardees-impact-page.test.tsx tests/seo/directory-links.test.tsx`

Expected: PASS with the new content tests and existing pagination/SEO tests green.

- [ ] **Step 6: Commit the semantic page change**

```bash
git add app/awardees/AwardeesPageClient.tsx tests/site/awardees-impact-page.test.tsx
git commit -m "feat: reframe awardees page around impact"
```

### Task 2: Editorial visual system and responsive verification

**Files:**
- Modify: `app/awardees/awardees.css:1-130`
- Verify: `app/awardees/AwardeesPageClient.tsx`

**Interfaces:**
- Consumes: `.impact-hero`, `.impact-proof-grid`, `.directory-intro`, and `.awardees-partnership-cta` markup from Task 1.
- Produces: responsive full-page visual treatment; no JavaScript interface.

- [ ] **Step 1: Replace spotlight styles with the editorial hero system**

In `awardees.css`, remove `.discovery-*` and `.spotlight-*` rules. Style `.impact-hero` as a generous editorial composition on the existing warm `#f7f6f2` field, with a narrow eyebrow, a large high-contrast headline, restrained orange accents, readable body copy, and a three-column proof grid separated by fine rules rather than cards.

- [ ] **Step 2: Refine directory transition and closing CTA**

Add `.directory-intro` styles that create a deliberate transition from hero to directory while preserving the current search and card geometry. Add `.awardees-partnership-cta` styles using the existing ink/orange palette, strong asymmetrical spacing, an editorial headline, and a minimum 44px partnership action with visible hover and focus states.

- [ ] **Step 3: Add tablet, mobile, and reduced-motion rules**

At `max-width: 1023px`, reduce hero scale and spacing. At `max-width: 767px`, stack proof points and CTA content, cap paragraph line length, keep the action full-width or naturally tappable, and prevent horizontal overflow. Update the existing reduced-motion selector to cover the new elements.

- [ ] **Step 4: Run static verification**

Run: `npm run typecheck`

Expected: exits 0 with no TypeScript errors.

Run: `npx vitest run tests/site/awardees-impact-page.test.tsx tests/seo/directory-links.test.tsx`

Expected: all focused tests pass.

- [ ] **Step 5: Verify the live page at desktop and mobile widths**

With the existing dev server, inspect `/awardees?view=archive&year=2026#leader-directory` at approximately `1133x985` and `390x844`. Confirm:

- No suggestion portraits appear above the directory.
- Hero headline and three proof points are legible and visually balanced.
- Search, filters, cards, pagination, and cohort links retain their behaviour.
- The closing CTA appears before the global newsletter/footer and links to `/partnership`.
- There is no horizontal scroll; keyboard focus is visible on the CTA and directory controls.

- [ ] **Step 6: Commit the visual treatment**

```bash
git add app/awardees/awardees.css
git commit -m "style: add editorial impact treatment to awardees"
```

### Task 3: Whole-change verification

**Files:**
- Verify: `app/awardees/AwardeesPageClient.tsx`
- Verify: `app/awardees/awardees.css`
- Verify: `tests/site/awardees-impact-page.test.tsx`

**Interfaces:**
- Consumes: completed Tasks 1 and 2.
- Produces: verified awardees impact redesign ready for review.

- [ ] **Step 1: Run the complete relevant test and lint gate**

Run: `npx vitest run tests/site/awardees-impact-page.test.tsx tests/seo/directory-links.test.tsx tests/site/impact-content.test.ts`

Expected: all tests pass.

Run: `npx eslint app/awardees/AwardeesPageClient.tsx tests/site/awardees-impact-page.test.tsx`

Expected: exits 0 without errors.

- [ ] **Step 2: Review the diff for scope and accidental edits**

Run: `git diff -- app/awardees/AwardeesPageClient.tsx app/awardees/awardees.css tests/site/awardees-impact-page.test.tsx docs/superpowers/specs/2026-12-03-awardees-impact-redesign-design.md docs/superpowers/plans/2026-12-03-awardees-impact-redesign.md`

Expected: only the approved hero, directory introduction, CTA, tests, and documentation are present; no unrelated dirty-worktree changes are included.

- [ ] **Step 3: Commit verification documentation if needed**

```bash
git add docs/superpowers/specs/2026-12-03-awardees-impact-redesign-design.md docs/superpowers/plans/2026-12-03-awardees-impact-redesign.md
git commit -m "docs: record awardees impact redesign"
```

