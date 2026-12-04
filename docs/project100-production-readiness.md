# Project100 referral and funding readiness

Reviewed 2 December 2026. Hold the public invitation and real-money launch. The updated application builds locally. A read-only check of the production site returned HTTP 404 for `/project100/join`. The active self-hosted Supabase REST API recognized the contribution ledger and returned `PGRST205` for both the referral codes and guest sessions tables. These checks requested zero database rows. A schema-cache miss alone cannot distinguish a missing migration from a stale PostgREST cache.

## Findings

| ID | Priority | Finding | Outcome |
| --- | --- | --- | --- |
| 1 | Release blocker | The deployed site and database API cannot currently serve the referral flow. | Coordinate the application release with the referral and funding migrations on Dokploy. Verify both database objects and API visibility before sharing links. |
| 2 | High | An expired or revoked guest cookie could fall through to a different Top100 session on the same browser. A database outage also looked like an expired login. | Guest-cookie requests now finish under that identity or require sign-in. Account lookup failures return a retryable error and preserve the cookie. See `lib/project100/guest-server.ts:42` and `app/api/member/project100/account/route.ts:17`. |
| 3 | High | Fixed-price naira contributions could accept a charge denominated in another currency. Processing evidence could also leave a legitimate payment permanently under review. | Only adaptive USD reservations can settle in another currency. Recognized processing states remain pending. Refunds, disputes and contradictory evidence stay out of available funding. See `lib/project100/impact/payment-evidence.ts:44`. |
| 4 | High | The Give screen could offer checkout with incomplete configuration. The application could accept sandbox credentials on the public production host. | The screen and checkout endpoint now share validated configuration. The live site requires the live Bachs API, an organization ID and a separate Project100 signing secret. Disabling new checkout still permits callbacks for existing payments. Saved checkout URLs are checked against the current host allowlist before reuse. See `lib/project100/impact/checkout-config.ts:3` and `lib/project100/impact/payments.ts`. |
| 5 | Medium | The global script policy allowed marketing scripts on the page holding one-time email and referral tokens. Unbounded request bodies also consumed memory before validation. | The invitation document restricts scripts and connections to its own origin. Access requests, webhooks and member photo uploads enforce streamed byte limits. See `next.config.mjs:166` and `lib/http/read-limited-body.ts:4`. |
| 6 | Medium | Reauthentication discarded the receipt or payment return. Verification emails were English-only and malformed links left users with a disabled button. | Sign-in preserves a validated Project100 path and approved payment identifiers. The email and landing page honor French, shared invitations fill the code, and incomplete links explain how to recover. See `lib/project100/guest-access.ts:26` and `app/project100/join/access-form.tsx`. |
| 7 | Medium | Long contribution histories required paginated reads to calculate a personal total. Concurrent changes could affect the result across pages. | The fallback is a single indexed, service-role-only aggregate over confirmed contributions for one member and group. NGN and USD remain separate. See `supabase/migrations/20261202083558_project100_guest_funding_hardening.sql:6`. |

## Participation and money checks

- An admin issues or revokes an invitation. A reusable referral admits guests who verify their own email before the referral expires or is revoked. Database tests admitted 251 distinct guests on one link and rejected a replayed email verification.
- The guest receives a separate, private Project100 identity. Account revocation blocked subsequent authenticated access and ballot participation. Ordinary group members can stand and vote in their own group. Only the elected leader can set its initial goal.
- Candidate records and downloadable receipts are scoped to the submitting or paying member. Group-only updates require matching membership. A contribution receipt requires confirmed payment. Certificates follow separate service and campaign rules.
- Local database tests exercised a referred guest’s donation, a retried reservation, duplicate settlement, a refund followed by a late success, and totals for other people and groups. Spending uses a group lock and available funds in the requested currency.
- Provider-facing tests verified signed events and checkout evidence against fixtures. Adaptive USD payments rely on Bachs binding the local charge to the authenticated completed checkout at the original USD price. The application does not estimate an exchange rate.
- The production build passed. The full suite passed 2,330 tests with 19 skipped, with both Project100 database suites enabled against disposable local PostgreSQL databases. Mobile browser checks covered the invite form, changing a code, French sign-in and incomplete verification links.

## Release checks still required

1. Verify migration history on the active Dokploy Supabase instance and release the matching code. This review added or relies on `20261202081109_project100_referral_access.sql` and `20261202083558_project100_guest_funding_hardening.sql`, along with the earlier Project100 migrations they depend on.
2. In the deployed application environment, run `npm run check:production -- --require-project100`. The local environment reported disabled checkout and a missing dedicated webhook secret. The check verifies configuration and cannot confirm inbox delivery or merchant settlement.
3. Confirm the Bachs merchant’s Project100 destination is `/api/webhooks/bachs-project100` and receives checkout completion, collection success, refund and dispute events. Keep the existing webhook active when pausing new contributions.
4. Use an authorized test inbox and merchant test environment to complete a new invitation, return to a specific receipt after sign-in, and reconcile a payment and reversal against the Bachs record. Confirm the dashboard and downloadable receipt follow the stored status. Verify sender delivery and callback health again on the deployed configuration before inviting the public.

No production deployment, account creation, email send, customer-record review or movement of funds was performed.
