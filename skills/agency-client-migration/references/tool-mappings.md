# Per-incumbent mapping notes

None of the five tools below publish a documented "export all clients as
CSV/JSON" schema (confirmed by web search for SocialPilot and Metricool — see
Sources; the same is true for Sendible, Vista Social, and Cloud Campaign, which
don't expose a public API/export reference for their client-management object at
all). So **every column mapping in this file is a best-guess based on the tool's
own UI terminology and general product knowledge, not a verified field name**,
except where marked "known" with a source.

Practically: an agency migrating from any of these tools will almost always be
hand-building (or lightly editing) the generic CSV from `import-schema.md` —
possibly starting from whatever client list / report export the source tool does
offer — rather than the skill parsing a native export format automatically. Treat
every table below as "what to look for and how to rename it," not as a promise
that the skill can ingest the tool's raw export unmodified.

Legend: **known** = the source concept is documented publicly (linked); **assumed**
= inferred from the tool's UI/marketing language, not verified against a document.

---

## Cloud Campaign

Cloud Campaign organizes work per "brand" (their term for a client account) inside
an agency's account. No public export/API reference for the brand list was found.

| Generic column                      | Source concept                                                                 | Status  |
| ----------------------------------- | ------------------------------------------------------------------------------ | ------- |
| `client_name`                       | Brand name                                                                     | assumed |
| `contact_email`                     | Brand primary contact / team member email                                      | assumed |
| `brand_name`                        | Same as brand name                                                             | assumed |
| `website`                           | Not surfaced in brand settings, typically absent                               | assumed |
| `timezone`                          | Brand-level posting timezone setting                                           | assumed |
| `primary_color` / `secondary_color` | Brand color picker (used for calendar labeling, not client-facing white-label) | assumed |
| `social_handles`                    | Connected account list per brand                                               | assumed |
| `staff_emails`                      | Team members assigned to the brand                                             | assumed |

No CSV export of the brand list is documented; expect to compile this manually
from the brand-switcher UI.

## SocialPilot

SocialPilot groups client accounts (Enterprise/Agency plans) and supports CSV
export for **posts and reports** — **known**, per SocialPilot's own product-update
post on CSV export ("Export Tabular Reports in CSV Format") — but that export is
for scheduled/published post data, not a client roster. No documented client-list
export or public API reference for the client object.

| Generic column   | Source concept                                                                                      | Status  |
| ---------------- | --------------------------------------------------------------------------------------------------- | ------- |
| `client_name`    | Client / workspace name in the client switcher                                                      | assumed |
| `contact_email`  | Client's login email (if client has portal access) or the agency's internal contact for that client | assumed |
| `brand_name`     | Same as client name; no separate "brand" field observed                                             | assumed |
| `timezone`       | Per-client scheduling timezone                                                                      | assumed |
| `social_handles` | Connected accounts list under "Accounts" per client                                                 | assumed |
| `staff_emails`   | Team member access list per client                                                                  | assumed |

SSO/API access is Enterprise-plan-only and its endpoint set is not publicly
documented — **known**, per SocialPilot's help content — so scripted extraction
isn't assumed to be available; plan for manual/CSV compilation.

## Sendible

Sendible's agency tier uses "Clients" as first-class objects with their own
branding and a client dashboard. No public API/export schema reference found for
the client object itself.

| Generic column                      | Source concept                                                        | Status  |
| ----------------------------------- | --------------------------------------------------------------------- | ------- |
| `client_name`                       | Client name                                                           | assumed |
| `contact_email`                     | Client dashboard login email                                          | assumed |
| `brand_name`                        | Client branding name (Sendible supports per-client white-label)       | assumed |
| `website`                           | Not typically stored per client                                       | assumed |
| `primary_color` / `secondary_color` | Client branding color settings                                        | assumed |
| `social_handles`                    | Connected "Services" (Sendible's term for social accounts) per client | assumed |
| `staff_emails`                      | Team member assignment per client                                     | assumed |

## Vista Social

Vista Social has a client-hub / workspace concept per client with its own
branding options (white-label client hub). No public export schema reference
found.

| Generic column   | Source concept                   | Status  |
| ---------------- | -------------------------------- | ------- |
| `client_name`    | Workspace / client name          | assumed |
| `contact_email`  | Client hub invite email          | assumed |
| `brand_name`     | Client hub branding name         | assumed |
| `primary_color`  | Client hub accent color          | assumed |
| `social_handles` | Connected profiles per workspace | assumed |
| `staff_emails`   | Team member access per workspace | assumed |

## Metricool

Metricool's White Label Add-on (WLA) uses "brands," "clients," "roles," and
"teams" as first-class, documented concepts — **known**, per Metricool's help
articles "WLA: About Clients, Roles, Brands and Teams" and "White Label
Integration Methods." Metricool does expose a general API (token-based,
`X-Mc-Auth` header, `userId`/`blogId` scoping — **known**) for exporting analytics
and managing brand assignment, but the search performed for this skill did not
turn up a documented "list all clients" export endpoint; treat client-roster
extraction as still requiring manual compilation from the WLA admin panel unless
the agency confirms otherwise.

| Generic column   | Source concept                                                   | Status                                       |
| ---------------- | ---------------------------------------------------------------- | -------------------------------------------- |
| `client_name`    | Client name in the WLA admin panel                               | known (concept) / assumed (exact field name) |
| `contact_email`  | Client's Metricool account email                                 | known (concept) / assumed (field name)       |
| `brand_name`     | Brand assigned to the client (a client can have multiple brands) | known (concept)                              |
| `timezone`       | Brand-level timezone (`blogId`-scoped)                           | assumed                                      |
| `social_handles` | Profiles connected under the brand                               | known (concept) / assumed (export shape)     |
| `staff_emails`   | Team roles assigned to the brand                                 | known (concept)                              |

Note: Metricool's client → brand relationship is **one-to-many** (a client can
have multiple brands/profiles). The generic schema in `import-schema.md` is
one-row-per-Aidelly-workspace; if a Metricool client has multiple brands that
should become separate Aidelly client workspaces, export one row per brand, not
per client, and use the brand name as `client_name`.

---

## Sources

- [Export Tabular Reports in CSV Format and Skip Design Hassle](https://www.socialpilot.co/product-update/export-tabular-report)
- [How Do I Create a CSV File For Bulk Scheduling? - SocialPilot Help](https://help.socialpilot.co/article/461-how-do-i-create-a-csv-file-for-bulk-scheduling)
- [White Label Integration Methods | Metricool](https://help.metricool.com/en/article/white-label-integration-methods-1povi41/)
- [WLA: About Clients, Roles, Brands and Teams | Metricool](https://help.metricool.com/en/article/wla-about-clients-roles-brands-and-teams-1dyags9/)
- [Basic Guide for API Integration | Metricool](https://help.metricool.com/basic-guide-for-api-integration-r97af)
- [API Access: Export your Metricool data to other tools and automate tasks | Metricool](https://help.metricool.com/api-access-export-your-metricool-data-to-other-tools-and-automate-tasks-x8ln5)
