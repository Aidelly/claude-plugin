# API calls per step

All tool names, parameters, and enums below were copied from the live tool
manifest at `docs/public-api/openclaw-tools.json` (also mirrored in
`docs/public-api/openapi.yaml`) as of this skill's authoring — every tool listed
here was grep-verified to exist in that file before being written down. If a
future API change renames or drops a tool, re-verify against that file before
trusting this doc.

Base URL / auth: same MCP server as the `aidelly-social` skill —
`https://app.aidelly.ai/api/mcp/public-api`, signed in with OAuth (Claude Code
prompts the user; no credentials are read from their machine). Pass
`workspace_id` to each tool (most write tools here take it); list workspaces
with `aidelly_list_workspaces` first.

All write tools require `idempotency_key` (string) — see SKILL.md "Idempotency"
for the key-naming convention used across this flow.

Rate limits: `X-RateLimit-Limit` / `X-RateLimit-Remaining` / `X-RateLimit-Reset`
/ `X-RateLimit-Reset-Epoch` / `X-RateLimit-Window-Seconds` (always 60) /
`X-RateLimit-Plan` headers on every response; `Retry-After` on `429`. No bulk
endpoint exists for any tool used in this flow — call them one client at a time.

---

## Step 1 — Parse + map

No API calls. Read and validate the export file locally against `import-schema.md`.

## Step 2 — Create client workspace

**Idempotency check:**

```
aidelly_list_workspaces {}
```

Match response `data.workspaces[]` where `kind === "client"` and
`name.trim().toLowerCase() === client_name.trim().toLowerCase()`. If found, reuse
that workspace's `id` and skip to step 3.

**Create (only if no match):**

```json
{
  "tool": "aidelly_create_workspace",
  "arguments": {
    "idempotency_key": "create-workspace:acme-dental",
    "name": "Acme Dental",
    "workspace_type": "traditional"
  }
}
```

There is no `kind` or `client`-flavored `workspace_type` parameter on this tool —
`workspace_type` only accepts `traditional` or `agentic`. Do not pass anything
else. The response's `id` is used as `workspace_id` in every subsequent step.

## Step 3 — Branding / white-label

**Per-client brand profile:**

```json
{
  "tool": "aidelly_update_brand_profile",
  "arguments": {
    "idempotency_key": "brand:acme-dental",
    "workspace_id": "<workspace_id from step 2>",
    "business_name": "Acme Dental Group",
    "website": "https://acmedental.com",
    "industry": "Dental",
    "contact_email": "owner@acmedental.com",
    "primary_color": "#1E88E5",
    "secondary_color": "#FFC107",
    "brand_voice": "friendly"
  }
}
```

Only include keys the import row actually has (all fields besides
`idempotency_key` are optional on this tool). Read-back with
`aidelly_get_brand_profile { "workspace_id": "..." }` if you need to confirm what
was written or to skip re-sending unchanged values on a re-run.

**Agency-level white-label (only if the agency asked for shared branding across
all client workspaces — one call, not per client):**

```json
{
  "tool": "aidelly_update_white_label_config",
  "arguments": {
    "idempotency_key": "agency-white-label:2026-09-migration",
    "brand_name": "MyAgency",
    "primary_color": "#0F172A",
    "logo_url": "https://cdn.myagency.com/logo.png"
  }
}
```

Read current config first with `aidelly_get_white_label_config {}` (no params) so
you only send fields that need to change.

## Step 4 — Invite client / staff

**Idempotency check:**

```
aidelly_list_workspace_members { "workspaceId": "<workspace_id>" }
```

Skip any email already present (active member or pending invitation) in
`data.members[]` / `data.invitations[]`.

**Invite:**

```json
{
  "tool": "aidelly_invite_workspace_member",
  "arguments": {
    "idempotency_key": "invite:acme-dental:owner@acmedental.com",
    "workspaceId": "<workspace_id>",
    "email": "owner@acmedental.com",
    "role": "client",
    "send_email": true
  }
}
```

`role` enum is `admin | member | client` (default `member`) — there is no
invite-able `owner` role. Repeat once per `staff_emails` entry with the role the
agency specified (default `member`).

## Step 5 — Connect links

**Idempotency check:**

```
aidelly_list_connect_links { "workspace_id": "<workspace_id>" }
```

Reuse an unrevoked link whose `title` matches instead of creating a new one.

**Create:**

```json
{
  "tool": "aidelly_create_connect_link",
  "arguments": {
    "idempotency_key": "connect-link:acme-dental",
    "workspace_id": "<workspace_id>",
    "title": "Acme Dental — reconnect socials"
  }
}
```

`password` is optional on this tool if the agency wants the link protected before
forwarding it to the client. The response includes the shareable URL — put it in
the hand-off report (step 7).

## Step 6 — Replicate queues / destination presets from template

**Read the template workspace:**

```
aidelly_list_queues { "workspace_id": "<template_workspace_id>" }
aidelly_list_destination_presets { "workspace_id": "<template_workspace_id>" }
```

**Idempotency check on the new workspace before creating each item:**

```
aidelly_list_queues { "workspace_id": "<new_workspace_id>" }
aidelly_list_destination_presets { "workspace_id": "<new_workspace_id>" }
```

Skip any `name` already present.

**Create a queue (channels copied with `platform` only — drop `accountId`,
it belongs to the template's own connected accounts):**

```json
{
  "tool": "aidelly_create_queue",
  "arguments": {
    "idempotency_key": "queue:acme-dental:evergreen-3x-week",
    "workspace_id": "<new_workspace_id>",
    "name": "Evergreen — 3x/week",
    "slots": [
      { "weekday": 1, "hour": 9, "minute": 0 },
      { "weekday": 3, "hour": 9, "minute": 0 },
      { "weekday": 5, "hour": 9, "minute": 0 }
    ],
    "timezone": "America/Chicago",
    "channels": [{ "platform": "instagram" }, { "platform": "facebook" }]
  }
}
```

Use the import row's `timezone` if present; otherwise reuse the template queue's
timezone.

**Create a destination preset (same `accountId`-dropping rule; also drop any
per-channel `transform.captionTemplate` if the template's caption references the
old tool by name — leave that for a human to review, don't guess):**

```json
{
  "tool": "aidelly_create_destination_preset",
  "arguments": {
    "idempotency_key": "preset:acme-dental:standard-fanout",
    "workspace_id": "<new_workspace_id>",
    "name": "Standard fan-out",
    "channels": [
      { "platform": "instagram", "accountId": "PENDING_RECONNECT" },
      { "platform": "facebook", "accountId": "PENDING_RECONNECT" }
    ],
    "defaults": { "appendUtm": true }
  }
}
```

`accountId` is `required` per-channel in the tool schema — there is no way to
create a preset with an unset channel account. Use a clearly-fake placeholder
value like `"PENDING_RECONNECT"` **only if the workspace has no accounts
connected yet** (the create call will likely reject or the preset will be
unusable until a real account is set), or — the safer default — **skip preset
replication until after step 5's connect link has been used and at least one
real account exists**, and note this in the report as a follow-up action rather
than creating a broken preset. Prefer the latter.

**Content automations:** `aidelly_get_content_automations { "workspace_id":
"<template_workspace_id>" }` to read what exists, for the report. Do not attempt
`aidelly_create_content_automation` — its request body is an undocumented opaque
`object` in both `openclaw-tools.json` and `openapi.yaml` (no listed properties),
so there is no safe way to replay a template automation's fields onto a new
workspace without guessing at an unpublished shape.

## Step 7 — Hand-off summary

No additional API calls — this step compiles the results of steps 2–6 already
collected (workspace ids, brand-profile write results, invitation results,
connect-link URLs, queue/preset names copied) into the table described in
SKILL.md.
