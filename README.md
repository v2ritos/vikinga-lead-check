# Vikinga Lead Check

A free, privacy-first **lead reconciliation audit for marketing agencies**. Compare actual ad form submissions (Meta Lead Ads / other lead generation sources) against an existing CRM export (HubSpot, Salesforce, or another CRM). Find exact source lead IDs missing from the CRM export, repeated IDs, CRM-only IDs, and blank ID rows.

## Beta 0.2

No API connections, tracking pixels, database, payments, or external scripts. CSV matching runs in the browser. No real customer information is included in this repository.

### Try locally

Serve the static files (e.g. `python3 -m http.server 8080 --directory dist`) and then open the local URL using your own browser. Use **Try sample data** for synthetic inputs. For an actual audit, export the same account/form/date range, filter confirmed tests/spam, and preserve the source's original lead ID as text in both exports. Use only records you're authorized to process.

### Test

`node --test test/core.test.mjs`

### Interpretation

An unmatched ID is an export discrepancy, not proof of a missing sale or an integration fault. Source IDs are exact strings with outer whitespace trimmed. A repeated ID is not proof of duplicate contacts. Review timing, filters, merge/deletion, consent and mapping. No live connection or automated repair is enabled. All repair must be scoped and authorized.

### Project

Built by [Vikinga Digital Agency](https://vikingadigital.agency/).

**Try the public beta:** https://vikinga-lead-check.nearbycapybara.chatgpt.site/

Public source is provided for inspection; licensing terms for redistribution are not yet selected.
