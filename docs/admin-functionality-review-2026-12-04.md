# Top100 admin review · 4 December 2026

All 32 production sidebar destinations were checked in a signed-in staff session. The table records the interaction or data actually observed for each feature. Existing automated tests and an isolated PostgreSQL instance covered state-changing workflows. Production sends, approvals, payments, publishing, deletions and settings saves were not submitted.

## Findings

| Priority | Workflow | Evidence and impact |
| --- | --- | --- |
| High | Award deliveries | Refresh reproduced the error. A read-only schema check against the active self-hosted Supabase API found the orders table, but the pickup query failed with PostgreSQL 42703 because `award_delivery_orders.tracking_status` is missing. The route returns 503 for the entire queue if either query fails. Staff can still open Assisted delivery requests. The expected column is defined in `supabase/migrations/20261202090000_award_delivery_tracking.sql`. |
| Fixed | Project100 participants | The reporting view was missing from the active self-hosted database. After applying the participant-view migration, the signed-in local admin page loaded 67 participants and offered pagination. |
| High | Insights | In the same signed-in review, Insights reported **0 events and 20 posts**. Events & invitations reported **13 events**, while Editorial reported **17 articles, all published**. Overview also reported **17 published stories**. Insights reads the public post and event feeds. The posts feed merges public and static content, and the events feed filters by publication and visibility. Some failed requests become empty lists. Use the same admin data sources for totals and surface failed sources as unavailable. |
| Configuration | Awardee conversations | The message list showed “Direct messaging is temporarily unavailable” after Try again. The repository explicitly pauses the conversation API with `DIRECT_MESSAGING_ENABLED = false`. The visible recipient picker and retry control imply that staff can start or recover a conversation. Make the paused state clear before those controls. |
| Configuration | AFL WhatsApp bot | Refresh status returned the unconfigured private-service message. Knowledge and announcement operations require that connection. |
| Configuration | Talent Network | The live route explicitly displayed its disabled state. The sidebar still offers it as a staff destination. |
| Reliability | Member Posts | One visit displayed a load error. Later visits loaded the moderation queue and an individual post expanded successfully. A single failure does not establish its frequency or cause. |

## Efficiency and mobile usability

The desktop measurements below are single observations at 1280px. Control counts include visible links, buttons, inputs, selects and textareas in the working area. Elapsed time includes browser automation and navigation, so it is not a benchmark or a production percentile.

| Populated page | Visible controls | DOM elements in working area | Observed time to the check |
| --- | ---: | ---: | ---: |
| Awards | 2,544 | 36,948 | 4.0 s |
| Member Posts | 1,122 | 10,763 | 3.2 s |
| Awardees | 719 | 9,665 | 3.1 s |

Awards and Member Posts render repeated row controls across long result sets. Awardees already paginates the rendered list but downloads and filters the directory in the browser. Paging the underlying queries and rendering secondary actions on demand would reduce work while preserving full exports and selection scope.

At 390 × 844px, all 32 landing screens had document width equal to viewport width at the point checked. The mobile drawer opened, its Member Hub link navigated to the correct page, and the drawer closed. Some pages were still fetching records during the width sweep. This was a layout check, not a device-wide accessibility certification or a before-and-after speed comparison.

## Functionality by admin feature

| Admin feature | Production check and outcome |
| --- | --- |
| Overview | Refresh completed and showed an updated timestamp. Published stories agreed with Editorial. |
| Awardees | A nonexistent name produced “No matching awardees.” The add form, spreadsheet import, organizations and profile-quality destinations opened in the earlier pass. |
| Talent Network | Disabled. Profile review and introductions could not be exercised live. |
| Team Operations | Expanded “How totals work”; the disclosure stayed open. Team performance and payout sections rendered. |
| Team Awardee Worklist | Submitted a nonexistent search. The worklist returned “0 matching” and “No matching awardees.” |
| Team Email Templates | New opened an empty template name field with the channel, subject and message controls available. |
| Users | A nonexistent search returned “No matching users.” Password recovery and role changes remain unverified in production. |
| Invites | Switching from Individual to Timed access removed the individual recipient field. Showing unavailable codes exposed expired records. |
| Member Hub | A nonexistent member search returned an explicit no-match state. Approval and broadcast controls were present. |
| Awardee conversations | Retried the message list and reproduced the paused-service message. |
| Awards | The Needs dispatch card filtered to the dispatch queue and displayed the empty result for its zero count. |
| Award deliveries | Refresh failed. Assisted delivery requests remained accessible. See the schema finding above. |
| Project100 Scholarship | Campaign and community figures loaded. The participant report initially failed. The follow-up above confirms the repair. Candidate referrals and the announcement composer opened in the earlier pass. |
| Programmes & Impact | Opened Tasks, 2027 Calendar, Programmes, Partnerships, Impact, Member interest and Weekly summaries. Each displayed its own heading or form. |
| Events & invitations | The registry showed 13 events. Create event opened the “Create New Event” dialog with date, programme and other inputs. |
| Festival interest | Selected the populated Dispatch metric and opened Dispatch requests. The fulfillment roster also opened in the earlier pass. |
| Interviews | Opened Applications and verified it became the selected tab. The interface reported 23 applications awaiting review. |
| Opportunities | New opportunity opened its entry dialog. |
| Feature Requests | A nonexistent name returned “No requests match these filters.” |
| Awardee onboarding | Edited and restored a welcome-form textarea in the browser. Save was not submitted. |
| AFL WhatsApp bot | Refresh status reproduced the missing connection. |
| Editorial | Article search returned “No matching articles.” Create article navigated to the new route; an existing article opened with Save changes available in the earlier pass. |
| Channel | With only a title, Add video was disabled. Adding a correctly shaped YouTube URL enabled it. No video was added. |
| Announcements | New Announcement opened the creation dialog. |
| Homepage | Add Section opened the Create New Section dialog. Reordering and visibility changes remain unverified live. |
| Member Posts | A later successful load allowed “Read the full post” to expand a moderation record. The intermittent loading error is recorded above. |
| Awardee features | Switched from Editor to Drafts & posts and observed the saved-drafts workspace. |
| Messages | A nonexistent inbox search returned “No matching messages.” |
| Email campaigns | Preview audience & email was disabled with blank content and enabled after entering a subject and message. Campaign delivery remains unverified. |
| Notifications | The send button started disabled and enabled after title and message were supplied. The unsent preview reflected both fields. |
| Insights | Refresh updated the timestamp. Event and post totals disagreed with their source workspaces. |
| Settings | Opened all ten tabs. Each became selected with one active tab panel. No settings were saved. |

## Project100 changes verified locally

The overview uses the admin stat-card treatment and keeps a two-column layout. The child sponsorship total and fundraising targets come from saved community goals. The existing annual campaign aim of 1,000 children appears separately. Membership comes from joined community members. Confirmed funds and delivery spending remain separate, with NGN and USD displayed independently.

In a local browser fixture at the reported 836px width, the sidebar disclosure opened and closed, the directory opened a community, and the overview had no page-level horizontal overflow. The team goal, contributions, supporters, project plans, delivery records and journal opened as separate tasks. A 390px check also found no page-level overflow in the sampled community views. The fixture exercised rendering and navigation. Production data changes and external delivery were not exercised.

## Automated verification

TypeScript passed. The main Vitest run had 2,339 passing tests, two failures and 40 opt-in database cases skipped. All 40 then passed against a disposable local PostgreSQL 16 cluster. Across the two runs, 2,379 main-app cases passed and two failed. The separate team-platform Vitest suite passed all 34 tests.

The database cases cover payment reconciliation, outreach claims and retries, Project100 financial records, participant totals, team goals, community announcements and governance. They exercise local transactions with fixtures. Production schema checks used zero-row reads. The initial audit used read-only production checks. The follow-up applied the participant view and reusable referral link migrations to the active database.

The two outstanding suite failures are the public page share-card coverage check for two Project100 routes and the Talent Network integration harness’s pinned public homepage check. Both also failed before the local Project100 admin changes.
