# Lead Check — seven-day release gate (2026-12-25 baseline)

**Status:** experimental QA branch; no live connectors or automated customer patches, no billing. All test inputs are synthetic. Current public beta stays CSV-only. 43 local Node tests passed on 2026-12-25: 11 existing CSV checks, 24 new event/identity and simulated patch checks, 8 offline API-shape/pagination checks. The 50,000-row test covers only the existing CSV reconciler, not the experimental engine. No platform API has been called.

## Core promise
Verify independently that each actual submitted inquiry has a durable receipt associated with the correct CRM record. A person can submit twenty distinct inquiries. A delivery retry of one source ID is not another inquiry. A second CRM contact with the same email is a duplicate *candidate*, not proof of identity. An existing contact without the current inquiry receipt may still represent a missed inquiry or an export/metadata gap; never call this a lost sale.

Track tenant, provider, source account and exact string lead ID (event key); CRM instance, object type and stable record ID (contact key); event/form/campaign timestamp, linkage, test flag and provenance. Maintain an append-only inquiry history and latest inquiry signal, without replacing original attribution, owner, opt-out or earlier history. Retention and notification settings require customer approval. Use only minimum necessary fields and a tenant-specific access model.

## Fault and patch matrix
| Hypothesis/case | Evidence and discriminator | Patch / prevention | Acceptance test |
|---|---|---|---|
| A person returns after three months | Different immutable event IDs linked to one known CRM identity, ordered by authentic submission timestamps | Attach a new inquiry, retain original history, update latest inquiry marker, notify assigned human internally if opted in; no second contact | 2 inquiries, 1 contact, original history and consent unchanged |
| Retry or repeated row | Same tenant/source/account/lead ID; conflicting payload reviewed | Durable unique event key, atomic insert and acknowledgement only after durable receipt; retry safely | Replaying 20 identical events yields 1 event; distinct IDs yield 20 |
| Multiple contact records with same email | Distinct CRM record IDs; compare manually against conversion, aliases, shared inboxes and legitimate records | Present candidate group, choose canonical record only with owner approval; export backup, no automatic destructive merge | No auto merge or consent change; unclear identity stays unresolved |
| Existing contact missing new inquiry | Exact event not in receipt history; candidate already exists | Verify identity and receipt coverage, then attach missing inquiry on existing record; preserve previous fields | Read back both contact and inquiry; rerun no new writes |
| New inquiry absent from CRM | Complete comparable source and destination coverage, sufficient wait, verify access and event-link evidence | Fetch source record within retention, validate mapping; stage a create-or-attach plan with owner approval and unique key | One receipt and target, retry does not duplicate, no sending |
| Mapping/rejected fields | Provider schema and rejected field/error evidence | Validate/transform only approved fields; retain dead-letter status and retry after fixing field mapping | Bad row isolated; no silent data loss or truncation |
| Delays/expired credentials/rate limiting | HTTP error, incomplete pagination, stale snapshot vs normal processing delay | Wait/backoff, resume cursor, request reauthorization as needed; never flag all records as lost | 401/403/429/timeouts and partial pages cannot establish completeness |
| Converted Salesforce Lead | Explicit Lead.IsConverted and ConvertedContactId, target Contact read back | Follow conversion link; no new Lead just because original is absent in filtered export | Same underlying inquiry not treated as new contact |
| Scope/date/test pollution | Date range, timezone, source account/form and destination CRM; test flag and confirmed spam | Explicit comparison scope; exclude verified tests/spam, quarantine invalid rows; no cross-tenant match | Distinct accounts cannot match by ID/email; test records excluded |
| Consent, suppression, deletion | Source permissions and CRM consent/deletion state | Preserve unsubscribe, use no marketing automation unless authorized; do not restore deleted contacts automatically | No change to consent/suppression or auto email |
| Cost and attribution mismatch | Ads Insights totals, attribution settings and actual submitted forms differ; source and receipt data needed | Separate financial/attribution audit module; never equate reported conversion totals with raw inquiries | Known synthetic fixture, then authorized historical spend and export |
| Preventive monitoring | Last successful snapshot, recorded coverage and lag, new discrepancy counts | Read-only scheduled reconciliation and health alert; dedupe incident/alert by stable key and track resolution | Repeat scans generate no duplicate alert, recovered event closes only after readback |

Some patches are only designed, not implemented. Offline simulator currently demonstrates attaching an approved inquiry to a specified existing contact with repeat-safe behavior. It does not implement create, merge, API writes, monitoring, authentication, storage, consent automation, or retry queues. Fixture adapters only map representative API response shapes; they are not live connectors.

## Official references (checked 2026-12-25)
- Meta: https://developers.facebook.com/docs/marketing-api/guides/lead-ads/retrieving/v2.8 — actual lead data via read/webhooks; notification needs follow-up retrieval, permissions and access review. Check current version at connector implementation.
- Meta: https://developers.facebook.com/docs/marketing-api/guides/lead-ads/testing-troubleshooting/v2.9/ — test leads not associated with paid ads; requires page/form role and access token.
- Google: https://developers.google.com/google-ads/webhook/docs/implementation — source lead ID, test indicator, key verification, deduplication.
- Google: https://developers.google.com/google-ads/webhook/docs/faq — test data / field mapping, CSV recovery limited to available window.
- HubSpot: https://developers.hubspot.com/docs/api-reference/latest/crm/objects/contacts/guide — contact upsert and merge; email partial upsert limitation, use custom unique property when suitable; inquiry receipt needs separate approved data model.
- HubSpot: https://developers.hubspot.com/docs/getting-started/account-types — free developer test accounts.
- Salesforce: https://developer.salesforce.com/docs/platform/api-rest/guide/resources-sobject-upsert-patch.html — unique external ID upsert, multiple matches error, update-only where supported, avoid broad access.
- Salesforce: https://developer.salesforce.com/docs/platform/api-rest/guide/quickstart.html — Developer Edition test environment.
- Google Ads: https://developers.google.com/google-ads/api/docs/best-practices/test-accounts — test accounts do not produce campaign serving metrics.
- Meta Ads Insights: https://developers.facebook.com/docs/marketing-api/insights/v9.0 — read access and metrics, not an event receipt ledger.
- Stripe: https://support.stripe.com/questions/how-do-i-test-my-integration-when-test-mode-isnt-available — separate sandbox, no real money.

## Week (NY): Dec 26–Jan 1
1. Dec 26 — independent regression, identity and coverage edge cases. Confirm project source and branch; baseline actual account access; no production writes.
2. Dec 27 — Meta and HubSpot official developer environment preflight. If authorized test access exists, run one test payload end-to-end and verify via reads. Otherwise report blocked in evidence log and proceed with contract fixtures; do not claim API verification.
3. Dec 28 — Salesforce Developer Edition preflight, converted Lead/Contact, unique external ID, duplicate handling. Only explicitly authorized test org, no production mutations.
4. Dec 29 — Google Lead Form webhook contract, authentication failures, pagination/timeouts, retry and recovery; distinguish Ads data from individual inquiries.
5. Dec 30 — repair plan review, idempotency/rollback, consent, concurrency, tenant separation, malformed data, load and security. No customer writes.
6. Dec 31 — preventive read-only monitor design and test alerts, incident dedupe, stale data and recovery; sample reconciliation with actual authorized historical exports if available; otherwise retain gap. No messages to third parties.
7. Jan 1 — rerun all tests independently, assess evidence and explicit go/no-go. Stripe sandbox only if authorized; activation of real payments is not part of this week. A passed synthetic test never counts as vendor or production validation.

## Gate for charging
- All synthetic regression and security cases pass; evidence records source revision, environment, input type, expected/actual results, errors, and date.
- Verified sandbox calls (Meta/HubSpot first) with real provider API response/readback and test inquiry history; permission and scope verified.
- Patch tested safe under replay, concurrent execution, failure/recovery, identity ambiguity and opted-out contacts; no unapproved merges or destructive writes.
- Preventive monitoring and notifications require proof of no false certainty for partial data and no duplicate signal.
- At least one authorized real pilot/data reconciliation with manually checked ground truth, relevant customer evidence, scope and limitations; willingness to pay separately verified.
- Stripe test successful, failed and duplicate webhook events; no real payments until owner authorizes. Pricing/terms agreement, data security, access controls, retention and applicable provider approval before launch.

A calendar week does not imply platform verification or release approval. Any unresolved gate remains blocked. No paid tools, ad spend, third-party outreach, account finance onboarding or publication from this branch.
