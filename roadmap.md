- [x] Add an Expenses tab to Admin Payments with actual Meta advertising costs, date filters and CSV export; verified credential path and expense calculations.
- [ ] Verify Expenses in the signed-in admin page — blocked by external unmanaged authenticated preview access.
- [x] Fix manual-payment linked-account lookup permissions without widening account access; confirmed deployed lookup uses existing admin-readable tables.
- [x] Let manual payments select existing enrollments and add optional payment recording to Enroll User.
- [x] Add manual payment recording from user profiles and Payments, with optional program enrollment; leave Azadeh's payment for the user to enter.
- [ ] Verify recording a manual payment while signed in as an admin — blocked by unavailable signed-in preview access.
- [x] Hide start dates for self-paced programs in Path and program details.
- [x] Add per-program payment-success booking-box visibility and a separate optional success video; verify both visibility states and video rendering in public previews.
- [ ] Verify saving payment-success settings through Admin with a real account — blocked by external unmanaged authenticated preview access.
- [x] Duplicate the IG Video page at /l/igthree with the supplied video and a separate Lead Center tab.
- [x] Show directly attached program playlists in the same titled learning layout as round playlists.
- [ ] Verify the enrolled self-paced program and playlist flow in the app — blocked by unavailable authenticated preview access.
- [x] Let admins attach courses and video playlists directly to programs and show them to enrolled students on program pages.
- [x] Unlock directly attached course lessons and audio/video playlists for active program enrollments.
- [ ] Verify the program content editor and enrolled student playback end to end — blocked by unavailable authenticated preview access.
- [x] Add campaign round sign-up, calendar-tap, and gift-based live attendee counts; verify attribution against existing data.
- [ ] Verify campaign round counts in the signed-in admin page — blocked by unavailable authenticated preview access.
- [x] Add Media Library selection to program intro, payment-success guide, and round video fields while retaining manual URLs.
- [ ] Verify saving Media Library selections in signed-in Admin — blocked by external unmanaged authenticated preview access.
- [x] Confirm viewing tracking is not currently recorded by these players; media playback uses existing direct-URL support, while new tracking would require updated iOS player code.- [x] Duplicate Start Ads as PowerFree (/r/powerfree): landing, thank-you, gift page, confirmation + show-up emails, Lead Center tab.
- [ ] Customize PowerFree email copy, landing text, gifts page and WhatsApp number — waiting on user.

- [x] Fix broadcast voice preview, recording cleanup, upload retry and clearer playback controls; verified actual microphone recording, playback, removal and phone layout.
- [ ] Verify broadcast voice upload and playback in a student's chat — blocked by external unmanaged signed-in preview access.
- [x] Add shared host assignment and dimension-grouped tags to video playlist create/edit forms and learner displays.
- [ ] Verify video playlist host/tag saving with an admin account — blocked by external unmanaged authenticated preview access.
- [x] Match Path, My Programs, Explore, and Player headers using the shared header design; checks pass.
- [ ] Verify the four headers while signed in — blocked by external unmanaged authenticated preview access.

- [x] Set the /l/igfreewebinar thank-you page video to YouTube GFinP-x2KXw via a per-campaign override; older IG Ads thank-you pages keep their current video. Verified play on mobile preview.

- [x] Apply the existing YouTube frame-mask setup to the /l/igfreewebinar thank-you video so its title bar and extra buttons are cropped; verified on the live preview.
- [x] Add the IG Free Webinar campaign tab in Lead Center with rounds, email status, recovery sends, engagement and signups; build passes.
- [x] Audit every IG Free Webinar email: confirmation and reminder deliveries verified; morning, exact-time, follow-up, gift and manual recovery coverage fixed and tested.
- [ ] Verify the IG Free Webinar tab in the signed-in Lead Center — blocked by external unmanaged authenticated preview access.
- [x] Restore PowerFree thank-you page’s original calendar-step-2/direct-message-step-3 order while keeping WhatsApp step 2 and calendar step 3 only on IG Free Webinar; verified both mobile pages.
- [x] Add a saved landing-section selector to program editing and share Acquisition sections across its landing and program pages; persistence tests and public phone/desktop views pass.
- [x] Apply the landing-page YouTube frame mask to program-page videos; confirmed YouTube playback advances and extra buttons are cropped.
- [ ] Verify saving the new program content selector in signed-in Admin — blocked by unavailable authenticated access for the external Supabase project.
- [x] Restore privacy-safe registrant details for thank-you-page WhatsApp prefill using private signup links; email-only lookups stay blocked and the mocked mobile flow passes.
- [x] Confirm repeat webinar registrations and scope gift-email deduplication to one send per email per campaign round; 11 focused tests pass.
- [x] Update both Start Ads follow-up offer links to December Special and second follow-up WhatsApp message to course enrollment; two destination tests pass and email sender deployed without sending emails.

- [x] Update IG Free follow-ups and Start Ads campaign emails to O.M.T (Offer, Message, Track); destination tests pass and all three senders deployed without sending emails.
- [x] Remove all email-reply invitations from PowerFree confirmation, reminders, nurture, follow-ups, gifts and recovery emails; nine templates rendered cleanly, five delivery tests passed, and four senders deployed without sending emails.
- [x] Add IG Free gift form with email/business, WhatsApp message and checklist short link; desktop/mobile submission and PDF verified, follow-up emails unchanged.
- [x] Add VSL pricing sub-links using existing program offer prices and labels; verified actual $297 Webinar special offer and tier in mobile/desktop guest cart, unknown offers rejected.
- [x] Enable revised IG Free attendee-only follow-ups at 2h and 24h after start with the special offer; 15 tests and authenticated no-send checks pass, deployment and exact jobs verified.

- [x] Change Audit 2027 to a seven-step popup with validation and back navigation; desktop/mobile flow and mocked final saving/WhatsApp handoff verified.
- [x] Add multi-select bottlenecks, an optional main question, and a thank-you page after the WhatsApp handoff; six rules tests and desktop/mobile mocked saving, WhatsApp, refresh and blocked-popup fallback checks passed. Independent review found no issues.

- [x] Audit 2027: ready-to-send offer panel in Lead Center (campaign + round, skipping Customer Acquisition buyers and linked emails), pre-filled email from the offer link, and a confirmation email after applying.
- [ ] Verify the Audit 2027 send panel counts and a test email while signed in as admin — blocked by unavailable signed-in preview access.

- [x] Merge Smart IG purchases, legacy rounds, students and waitlist into Acquisition; preserved current Acquisition enrollments for 17 overlapping students.
- [x] Verify merged totals, payment history, session links and existing Acquisition assignments: 291 orders, 323 enrollments, 7 rounds; all financial signatures and 311 original enrollments unchanged.

- [x] Rechecked all Smart IG record references, moved its remaining audience targeting, removed duplicate tags/host metadata and deleted the retired catalog entry. Acquisition retains 291 payment records, 323 enrollments, 7 rounds and all 12 legacy sessions; financial and round signatures match the pre-merge snapshot. Updated profile-analysis invitation defaults and buyer export choices to Acquisition.

- [x] Replace Admin Overview with the approved simple dashboard, accurate counts and period comparisons; desktop/mobile sample-data checks pass.
- [x] Add Meta leads alongside spend using the existing protected report; deployed, seven calculation tests pass, live Meta counter verified.
- [x] Add This year, All time and Compare months to Admin Overview; calendar ranges, monthly trends and comparison rules have focused tests.
- [x] Move Overview comparison directly under the period buttons, add Custom dates mode, month-to-date labeling, payment counts, raw delta/color cues, all non-cancelled Acquisition enrollments and per-range fetching.

- [ ] Verify the new Overview with real signed-in admin data — blocked by unavailable external Supabase preview session.

- [x] Connect Google Calendar and mirror all upcoming group live sessions onto it, updating after session or round changes in Admin.

- [x] Move Calendly out of Programs into its own admin page with searchable bookings, status/program/meeting filters and saved meeting actions; sample-data desktop/mobile checks and three rule tests pass.
- [ ] Verify Calendly bookings and sync with real signed-in admin data — blocked by unavailable external Supabase preview session.
- [x] Add Mark complete / Reopen client to 1:1 client cards with a collapsible Completed group; verified with mocked admin data.
- [ ] Verify completing a real 1:1 client while signed in — blocked by unavailable signed-in preview access.

- [x] Add /l/special English offer with inline application and optional SMS consent; desktop/mobile checks, consent tests, live saving and one owner notification verified. No live SMS sending.
