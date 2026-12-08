# Ball Knower legal and release-readiness audit
Date: 2026-11-30. Preliminary source review, not legal advice or certification. No production browser, native-device, payment, or accessibility tests performed. Do not treat a policy page as proof of compliance.

| Checklist item | Preliminary finding / action |
|---|---|
| 1 Privacy policy | Existing public and in-app notices; align dates and contents with messages, checkout, payment processor, retention, data rights, AI providers, approximate location and deletion exceptions. Verify actual production data flows. |
| 2 Terms | Existing public and in-app terms predate newer commerce; document digital item licenses, BK Coins, Legends packs, purchase and account rules; verify free fantasy vs paid goods. Obtain counsel approval. |
| 3 Cookie policy | New storage notice in this branch; inventory actual browser/native SDK storage, vendors, duration, purposes and applicable exceptions before publishing. |
| 4 Cookie consent | New opt-in choice and gates in this branch; validate no optional calls before choice and after withdrawal, cross-tab behavior, guest and native behavior, SDK reinjection, no inaccessible overlays, equal choices and preference persistence. |
| 5 Refund policy and consent | Store settlement/refund test code exists; consumer-facing terms and checkout acknowledgment need review. Verify actual platform-specific purchase/refund paths and rights; never state all sales final regardless of law. |
| 6 Necessary data only | Inventory each table/storage bucket/provider, retention periods, access control, deletion and backups. Include chats, photos, game reports, billing and analytics. |
| 7 Analytics | Vercel and approximate visitor-location code found; main previously initialized both without a choice; location uses persistent local ID but daily hashed server key. Verify path/event redaction and server retention. |
| 8 Third-party embeds | Inventory SDKs, external media, embeds, links, AI vendors and outbound data; consent where required and contracts/transfer review. |
| 9 Accessibility | Target WCAG 2.2 AA for web interface; audit all modes and checkout using automated + manual keyboard/screen reader checks and game-specific alternatives. |
| 10 Image alt text | Review informational images and empty alt for decorative assets; 3D canvas alternatives. |
| 11 Contrast | Measure text and controls, particularly gold/gray on dark, focus states, small footer text, disabled controls. |
| 12 Keyboard forms | Test focus order, dialog focus/escape/return, visible focus, form labels, validation and touch targets. |
| 13 Button labels | Accessible names for icon-only controls; semantic button/link elements, clear purchase actions and loading/error announcements. |
| 14 Fake reviews | Audit testimonials, rating prompts and marketing; no fabricated/incentivized misleading reviews. |
| 15 Unproven claims | Verify marketing, AI accuracy, privacy promises, security, licensing and sports data claims. |
| 16 Business details | Existing support email; owner to confirm legal operator name, applicable business address and jurisdiction. Do not publish private home address without approval. |
| 17 Copyright | Existing photo and data credits; audit commercial usage rights for every photo, logo, team/player likeness, music, 3D model, artwork and API data; attribution alone does not establish rights. |
| 18 Local laws | Identify launch markets, privacy thresholds, consumer rights, tax, children's privacy, fantasy/contest laws and app-store rules; legal review before paid/prize contests. |
| 19 Other risks | See release blockers below. |

## Additional release blockers
- Children: determine intended age audience and COPPA applicability; implement appropriate age/parental consent or exclusion flow, youth safety, retention and moderation; not just a disclaimer.
- Commerce: confirm actual enabled SKUs, storefront regions, payment vendors, taxes, real-money purchase flow, virtual currency noncashability, chargebacks, duplicate purchases and restores. Review native Apple and Google payment rules by market. Keep randomized paid packs disabled pending accurate odds disclosure and applicable law/store review; verify server odds match displayed probabilities.
- Fantasy/picks: keep paid contest entry fees, real-world prizes, cash-outs and wagering disabled unless separately reviewed and licensed where required. PA law defines regulated fantasy contests around entry fees and prizes; review all launch jurisdictions.
- Community: test report/block/moderation, enforcement, safety contact, age protections, abuse response and content retention.
- AI: validate actual data sent and retention/no-training settings rather than relying on statements; document optional image processing and third-party providers. Verify public policy and in-app copy are consistent.
- Security: test authentication, RLS, access/erasure, webhook verification, rate limits, sensitive logging and account deletion (including purchase records that must be retained).
- Operator decisions: confirm business identity, launch markets/age range, purchase/refund model, music/art licensing and provider agreements. Have qualified counsel review final legal text. No production legal claims or policies approved by this branch.

## Acceptance gates for the initial privacy patch
1. Run typecheck/build and existing regression suites.
2. Fresh browser: no Vercel analytics events or location request before selection, after decline or after reload with decline. Allow triggers only intended analytics; reopen preferences and decline, verify future network calls stop; test multiple tabs and blocked storage.
3. Validate SDK script behavior after consent withdrawal; inspect browser requests and stored keys, confirm no leakage of invite codes or personal data. Audit other SDKs independently.
4. Test keyboard navigation, screen readers, zoom, mobile safe areas and whether the consent panel obscures navigation/game controls; guest, signed-in and native wrapper.
5. Confirm all policies and consent links work, update privacy inventory, ensure disclosures match production, and obtain review before merge.

## Official references
- Apple App Review Guidelines: https://developer.apple.com/app-store/review/guidelines/
- FTC COPPA FAQ: https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions
- W3C WCAG 2.2: https://www.w3.org/TR/WCAG22/
- ICO storage/access technology guidance: https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/
- Pennsylvania fantasy contests statute: https://www.legis.state.pa.us/WU01/LI/LI/CT/HTM/04/00.003..HTM
