# Generic client-import schema

This is the schema `scripts/validate-import.ts` and step 1 of the skill expect.
No incumbent white-label tool ships this exact shape — it's a normalized format
the skill defines so it can accept a CSV or JSON export from any of them (or a
hand-built spreadsheet) after a light relabeling pass. `references/tool-mappings.md`
maps each incumbent's real export columns onto this schema, and marks which
mappings are confirmed vs. assumed.

## Format

- **CSV**: one row per client, header row required, UTF-8, comma-delimited.
  Multi-value fields (`social_handles`) are `|`-delimited within the cell
  (e.g. `instagram:acme_co|facebook:AcmeCoOfficial`).
- **JSON**: an array of objects, one per client, using the same field names.
  Multi-value fields are native arrays of `{platform, handle}` objects.

## Columns

| Column            | Required | Type                                                                                 | Notes                                                                                                                                                                                                          |
| ----------------- | -------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `client_name`     | yes      | string, 1–100 chars                                                                  | Becomes the Aidelly workspace `name`. Must be unique within the import — duplicates are flagged, not deduped automatically.                                                                                    |
| `contact_email`   | yes      | email                                                                                | The client's own login. Invited at `role: client` in step 4.                                                                                                                                                   |
| `brand_name`      | no       | string, ≤200 chars                                                                   | Maps to `aidelly_update_brand_profile.business_name`. Falls back to `client_name` if omitted.                                                                                                                  |
| `website`         | no       | URL                                                                                  | Maps to `business_name`'s `website`.                                                                                                                                                                           |
| `industry`        | no       | string, ≤100 chars                                                                   | Free text (e.g. "Dental", "Real estate").                                                                                                                                                                      |
| `timezone`        | no       | IANA tz (e.g. `America/Chicago`)                                                     | Used when replicating queues in step 6 if the client needs a different timezone than the template. Defaults to the template workspace's timezone if omitted.                                                   |
| `primary_color`   | no       | hex `#RRGGBB`                                                                        | Maps to `aidelly_update_brand_profile.primary_color`.                                                                                                                                                          |
| `secondary_color` | no       | hex `#RRGGBB`                                                                        | Maps to `aidelly_update_brand_profile.secondary_color`.                                                                                                                                                        |
| `brand_voice`     | no       | one of `professional, friendly, casual, authoritative, playful`                      | Any other value is dropped with a warning — the API rejects values outside this enum.                                                                                                                          |
| `staff_emails`    | no       | `\|`-delimited emails (CSV) / array (JSON)                                           | Agency staff invited to this client workspace alongside the client contact. Role for these is set once for the whole run (see SKILL.md step 4), not per row.                                                   |
| `social_handles`  | no       | `platform:handle` pairs, `\|`-delimited (CSV) / array of `{platform, handle}` (JSON) | **Informational only** — cannot be used to auto-connect accounts (OAuth can't be migrated). Included in the hand-off report so the agency/client know what to reconnect. Not passed to any create/update call. |
| `notes`           | no       | free text                                                                            | Passed through to the hand-off report verbatim; never sent to the API.                                                                                                                                         |

## Example — CSV

```csv
client_name,contact_email,brand_name,website,industry,timezone,primary_color,secondary_color,brand_voice,staff_emails,social_handles,notes
Acme Dental,owner@acmedental.com,Acme Dental Group,https://acmedental.com,Dental,America/Chicago,#1E88E5,#FFC107,friendly,manager@myagency.com,instagram:acme_dental|facebook:AcmeDentalGroup,VIP client - prioritize
Blue Coast Realty,hello@bluecoastrealty.com,,https://bluecoastrealty.com,Real estate,America/Los_Angeles,,,professional,,instagram:bluecoastrealty,
```

## Example — JSON

```json
[
  {
    "client_name": "Acme Dental",
    "contact_email": "owner@acmedental.com",
    "brand_name": "Acme Dental Group",
    "website": "https://acmedental.com",
    "industry": "Dental",
    "timezone": "America/Chicago",
    "primary_color": "#1E88E5",
    "secondary_color": "#FFC107",
    "brand_voice": "friendly",
    "staff_emails": ["manager@myagency.com"],
    "social_handles": [
      { "platform": "instagram", "handle": "acme_dental" },
      { "platform": "facebook", "handle": "AcmeDentalGroup" }
    ],
    "notes": "VIP client - prioritize"
  }
]
```

## Validation rules (enforced by `scripts/validate-import.ts`)

- `client_name` and `contact_email` are required; a missing value fails the row.
- `contact_email` must match a basic email shape (`x@y.z`); malformed emails fail
  the row.
- `client_name` values must be unique (case-insensitive, trimmed) within the file;
  duplicates are reported as warnings, not failures — the skill still needs the
  user to resolve them before step 2, per SKILL.md.
- `primary_color` / `secondary_color`, if present, must match `^#[0-9A-Fa-f]{6}$`.
- `brand_voice`, if present, must be one of the five enum values; anything else is
  a warning (dropped, not a hard failure) since it's not required to create the
  workspace.
- `timezone`, if present, is checked against the IANA tz database via
  `Intl.supportedValuesOf('timeZone')`; unrecognized values are a warning.
- Unknown extra columns are ignored with a warning (helps catch a typo'd header
  without hard-failing the whole import).
