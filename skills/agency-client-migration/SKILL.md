---
name: agency-client-migration
description: Port an agency's entire client roster from another white-label social tool (Cloud Campaign, SocialPilot, Sendible, Vista Social, Metricool, or a generic CSV/JSON export) into Aidelly in one guided pass — parse and map clients, create workspaces, apply branding, invite people, generate social re-auth connect links, and replicate the agency's standard queues/presets from a template workspace.
---

# Agency Client Migration

Use this skill when an agency wants to move **all** of its clients out of another
white-label agency tool and into Aidelly, or says something like:

- "Here's my export from \<tool>, set up all my clients in Aidelly."
- "Migrate my agency from SocialPilot / Sendible / Vista Social / Metricool / Cloud
  Campaign to Aidelly."
- "Bulk onboard my clients and copy my usual setup to each one."

This skill drives Aidelly's public API through the MCP tools listed in
`references/api-calls.md`. It does **not** call any source-tool API — no such
export API exists yet for any of the five incumbents. It works entirely from a
CSV/JSON file the agency provides, using the generic schema in
`references/import-schema.md`.

**OAuth/social account connections cannot be migrated.** Every social account has
to be re-authorized inside Aidelly by whoever owns the login for that platform.
This skill's job is to get every client workspace created, branded, staffed, and
handed a connect link — not to reconnect accounts itself.

## Before you start

1. Ask for the export file (CSV or JSON) if the user hasn't attached one. If they
   don't have one yet, point them at `references/import-schema.md` and, if they
   name their source tool, at the matching section of `references/tool-mappings.md`
   so they know what to export and how to relabel columns.
2. Ask which **existing Aidelly workspace** should serve as the **template**
   (queues, destination presets, and — for the agency's own branding — the
   white-label config) — step 6 clones from it. Skip step 6 if the agency doesn't
   want that yet, or has no template workspace.
3. Confirm the plan is a **dry run** unless the user explicitly asks to execute.
   Dry run = steps 1–2 only (parse, map, print the confirmation table); no writes.

## The guided flow

### 1. Parse + map, with a confirmation table

Run `scripts/validate-import.ts` against the file (no network calls — see
"Validation script" below). It normalizes rows to the generic schema and prints
one row per client with: `name`, `brand_name`, `contact_email`, `timezone`,
`social_handles`, and any validation errors/warnings.

Show the user this table before doing anything else. Call out:

- Rows with errors (missing required column) — these are skipped, not guessed at.
- Columns you inferred from a tool-specific mapping (mark them, per
  `references/tool-mappings.md`, as "mapped from `<source column>`, assumed").
- Duplicate client names — ask the user to resolve before creating workspaces.

Get explicit confirmation ("yes, create these N clients") before step 2. This is
the one place in the flow that must not be skipped, even outside dry-run mode.

### 2. Create a client workspace per row

For each confirmed row, call `aidelly_create_workspace`
(`references/api-calls.md#create-workspace`). **Idempotency check first** — see
"Idempotency" below; skip creation (and every later step's create calls) for any
client that already has a matching workspace, and report it as `already_exists`
rather than re-running the whole pipeline blindly.

`aidelly_create_workspace` has no "client" workspace type — pass
`workspace_type: "traditional"`. The own/client distinction
(`kind: own | client` on `GET /workspaces`) is set by Aidelly based on ownership
and invitation, not by a create-time flag; don't invent a parameter that isn't in
the tool schema.

### 3. Apply branding / white-label

Per client, call `aidelly_update_brand_profile` with whatever the export carries
(`business_name`, `website`, `industry`, `contact_email`, `primary_color`,
`secondary_color`, `brand_voice`). Only send fields the row actually has —
partial data is fine; don't fabricate colors or voice.

If the agency wants shared white-label branding (the agency's own logo, colors,
and domain shown across all client workspaces) rather than per-client brand
profiles, that's an agency-level, one-time `aidelly_update_white_label_config`
call — not per client. Ask before calling it, since it affects every workspace
under the agency, not just the ones being migrated.

### 4. Invite the client / staff at the right role

For each contact in the row (client contact email, plus any staff emails the
agency wants added to every new client workspace), call
`aidelly_invite_workspace_member` with the new workspace's id. Role mapping:

- The client's own contact → `role: "client"` (client-facing, restricted access).
- Agency staff who should manage the account → `role: "admin"` or `"member"`
  per what the agency specifies (default `"member"` if unstated).
- There is no invite-able `"owner"` role — the workspace creator is the owner.

Skip invites for emails already listed in `aidelly_list_workspace_members` for
that workspace (idempotency).

### 5. Generate connect links for social re-auth

OAuth tokens cannot be migrated — call this out to the user explicitly, once, up
front, not just in the final report. Per client workspace, call
`aidelly_create_connect_link` with a descriptive `title` (e.g. `"<Client
Name> — reconnect socials"`). Collect the returned URL for the hand-off report.
Do not attempt to guess which platforms to pre-select; connect links let the
recipient choose at connect time.

Before creating, call `aidelly_list_connect_links` for the workspace — if an
unrevoked link with a matching title already exists, reuse it instead of creating
a duplicate.

### 6. Replicate the agency's standard setup (optional, template-based)

Skip this step if no template workspace was chosen in "Before you start".

1. `aidelly_list_queues` and `aidelly_list_destination_presets` on the template
   workspace.
2. For each item, `aidelly_create_queue` / `aidelly_create_destination_preset` on
   the new client workspace, copying `name`, `slots`, `timezone`, `channels` (for
   queues) or `channels`, `defaults` (for presets). **Channel `accountId` values
   cannot be copied** — the template's connected accounts belong to that
   workspace. Create the queue/preset with `platform` only (drop `accountId`) and
   flag it in the report as "needs account selected after re-auth."
3. Check `aidelly_list_queues` / `aidelly_list_destination_presets` on the new
   workspace first and skip any name that already exists (idempotency).

Content automations are **out of scope for v1**. `aidelly_create_content_automation`
exists, but its request body is documented in both
`docs/public-api/openclaw-tools.json` and `docs/public-api/paths/automations.yaml`
as an opaque `type: object` with no listed properties — there's no published field
list to read from a template automation and replay onto a new workspace safely.
Read the template's automations with `aidelly_get_content_automations` for the
report only (so the agency knows what didn't get copied), and note this as a known
gap rather than guessing at an undocumented payload shape.

### 7. Hand-off summary

Produce one table, one row per client, with columns: `client name`, `workspace id`,
`status` (`created` / `already_existed` / `failed`), `branded` (yes/no/partial),
`invited` (who, what role), `connect link` (URL), `queues/presets copied` (count),
and `needs human` (free text — e.g. "reconnect Instagram + Facebook", "verify
brand color", "resolve duplicate name before re-run").

End with the connect links pulled into their own copy-paste-friendly list so the
agency can forward them to each client.

## Idempotency

Re-running this skill on the same file must not create duplicate workspaces,
members, connect links, queues, or presets. There is no server-side uniqueness
constraint on workspace name, so the skill enforces this client-side:

1. Before step 2, call `aidelly_list_workspaces` once and match by exact `name`
   (case-insensitive) among workspaces with `kind: "client"`. A match means
   "already exists" — record its id and skip to step 3 for that client using the
   existing workspace.
2. Before step 4, call `aidelly_list_workspace_members` for the workspace and
   skip emails already present.
3. Before step 5, call `aidelly_list_connect_links` and reuse a match by title.
4. Before step 6, call `aidelly_list_queues` / `aidelly_list_destination_presets`
   on the new workspace and skip names already present.
5. Every write tool call also carries a stable `idempotency_key` derived from
   `<step>:<client-row-id>:<field-being-written>` (e.g.
   `create-workspace:acme-co`, `invite:acme-co:client@acme.com`) so that even a
   retried call with the exact same payload after a network failure replays the
   stored response instead of erroring or duplicating.

## Rate limits and batching

The public API returns `X-RateLimit-*` headers on every response and `Retry-After`
on `429`s, in a 60-second rolling window (see `references/api-calls.md`). There is
no documented bulk-create endpoint for workspaces or any other resource in this
flow — process clients **serially**, not in parallel, and on a `429` wait the
`Retry-After` duration (or the `X-RateLimit-Reset` timestamp) before continuing.
For a large roster (dozens of clients), tell the user up front this will take
multiple minutes and that you'll checkpoint progress so it can resume.

## Dry-run mode

Default to dry-run unless the user says to execute. Dry-run runs step 1 (parse +
map + confirmation table) and stops. It never calls a write tool. Explicitly ask
"proceed to create these N workspaces?" before switching out of dry-run.

## Partial failure

If a write call fails partway through a client's steps (e.g. workspace created but
brand-profile update fails), do not roll back the workspace — leave it and mark
that client's row `partial` in the report with the specific failed step and error
message. Continue to the next client rather than aborting the whole run; a broken
row for one client shouldn't block the other 99. At the end, list every `partial`
or `failed` client with enough detail (step, error, idempotency key used) that a
re-run of just this skill will pick up cleanly where it left off, thanks to the
idempotency checks above.

## Validation script

`scripts/validate-import.ts` is a standalone, no-network CLI: it reads a CSV or
JSON export, validates it against `references/import-schema.md`, and prints the
mapping/confirmation table used in step 1. Run it directly, or ask the user to
run it, before starting the live flow:

```bash
npx tsx integrations/claude-plugin/skills/agency-client-migration/scripts/validate-import.ts <path-to-export.csv|.json>
```

See `references/api-calls.md` for the exact MCP tool calls and sample payloads,
`references/import-schema.md` for the generic schema, and
`references/tool-mappings.md` for per-incumbent column mappings.
