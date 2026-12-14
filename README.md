# Aidelly Claude Code Plugin


Automate Aidelly social media management directly from Claude Code. Create, schedule, and manage posts across all connected platforms with AI-powered MCP tools.

## Features

- **Create & Schedule Posts** – Publish instantly or schedule for later across multiple platforms
- **Approval Workflows** – Require and manage post approvals before publishing
- **Analytics** – Pull engagement metrics and top-performing content
- **Multi-Platform Support** – Instagram, Facebook, LinkedIn, Twitter/X, TikTok, YouTube, Pinterest, Bluesky, Threads, Mastodon, Google Business
- **Media Upload** – Fetch and upload images/videos directly
- **Agency Client Migration** – Port a client roster from another white-label
  tool into Aidelly in one guided pass (see [Skill Documentation](#skill-documentation))

## What the Aidelly server's tools can do

The plugin connects Claude to Aidelly's hosted MCP server. Some of its tools act in the real world, as listed below. Each tool works only inside the workspaces your Aidelly account can access, and only with the role you have there.

- **Publish:** post to your connected social accounts now or on a schedule, edit or reschedule posts, schedule drafts in bulk, add items to queues, and run content automations, bulk fill and repurpose jobs that create posts (`aidelly_create_post`, `aidelly_create_scheduled_post`, `aidelly_bulk_create_posts`, `aidelly_schedule_drafts`, `aidelly_update_post`, `aidelly_update_scheduled_post`, `aidelly_add_queue_items`, `aidelly_trigger_content_automation`).
- **Send:** reply to inbox messages and comments on your social accounts, post and edit comments, set up inbox automations that reply for you, email workspace invitations, email scheduled reports, and send event notifications to a webhook URL you give (`aidelly_reply_to_inbox_item`, `aidelly_create_post_comment`, `aidelly_create_inbox_automation`, `aidelly_invite_workspace_member`, `aidelly_create_report_schedule`, `aidelly_create_webhook`).
- **Delete:** delete or cancel posts, scheduled posts, drafts, comments, campaigns, tasks, calendar events, short links, webhooks, automations, report schedules, brain documents and whole workspaces; archive brain entries; disconnect an ecommerce store (`aidelly_cancel_post`, `aidelly_cancel_scheduled_post`, `aidelly_delete_*`, `aidelly_archive_brain_entry`, `aidelly_disconnect_ecommerce_store`).
- **Pay:** no tool charges a card, buys anything or changes your Aidelly plan. Some tools use your plan's AI credits or quotas: AI generation, prompts, photos, repurposing, bulk fill, analytics insights, and tracking competitors or creators.
- **Change access:** invite, update or remove workspace members and revoke invitations; create, update or revoke share links (client review links, report links, calendar share links, social connect links); create, update or delete workspaces; change approval settings and white-label settings (`aidelly_invite_workspace_member`, `aidelly_update_workspace_member`, `aidelly_remove_workspace_member`, `aidelly_revoke_workspace_invitation`, `aidelly_create_client_review_link`, `aidelly_revoke_client_review_link`, `aidelly_create_report_link`, `aidelly_revoke_report_link`, `aidelly_create_connect_link`, `aidelly_revoke_connect_link`, `aidelly_create_workspace`, `aidelly_delete_workspace`, `aidelly_update_approval_settings`, `aidelly_update_white_label_config`).

All other tools read data (posts, analytics, inbox, workspaces, brand profiles) or create drafts that nothing publishes until you schedule them.

## Installation

> **Sign-in is one click.** The Aidelly MCP server supports OAuth 2.1 with PKCE and dynamic client registration. Claude walks you through an Aidelly login and consent screen, so there's no key or workspace ID to copy, and the plugin never reads credentials from your machine.

### Install via Claude Code Plugin Marketplace

```bash
/plugin marketplace add Aidelly/claude-plugin
/plugin install aidelly@aidelly
```

Then sign in to Aidelly (see [Setup](#setup) below).

## Setup

### 1. Sign in

The first time Claude uses an Aidelly tool, Claude Code asks you to sign in:

1. Run `/mcp` in Claude Code and choose **aidelly → Authenticate** (or start with any Aidelly request).
2. Your browser opens the Aidelly login and consent screen. Log in and approve access.
3. Return to Claude Code. The server shows as connected.

Signing in needs an Aidelly plan that includes API access. The token is issued to your account and expires; sign in again from `/mcp` when it does.

### 2. Pick a workspace

If you manage several workspaces, ask Claude to list them (`aidelly_list_workspaces`) and say which one to use. Claude passes the workspace to each tool, so there's nothing to configure.

### 3. Verify the connection

In Claude Code, run:

```
List my Aidelly workspaces and connected accounts.
```

Claude should return your workspace data.

## Usage

### Create a Post

```
Create a new post on Instagram with the text "Hello world!" and upload media.
```

### Schedule a Post

```
Schedule a post for tomorrow at 2 PM with approval required.
```

### Check Pending Approvals

```
List all posts waiting for approval and approve the first one.
```

### Pull Analytics

```
Get the top 10 posts from the last 30 days and their engagement metrics.
```

## Skill Documentation

- **Social autopilot** — create/schedule/approve posts, pull analytics:
  [skills/aidelly-social/SKILL.md](./skills/aidelly-social/SKILL.md)
- **Agency client migration** — port an agency's whole client roster from
  another white-label tool (Cloud Campaign, SocialPilot, Sendible, Vista Social,
  Metricool, or a generic CSV/JSON export) into Aidelly in one guided pass —
  workspace creation, branding, invites, social re-auth connect links, and
  queue/preset replication from a template workspace:
  [skills/agency-client-migration/SKILL.md](./skills/agency-client-migration/SKILL.md)

## Configuration

### .mcp.json

The plugin wires to Aidelly's remote MCP server over streamable HTTP. There are no headers and no environment variables; OAuth handles sign-in:

```json
{
  "mcpServers": {
    "aidelly": {
      "type": "http",
      "url": "https://app.aidelly.ai/api/mcp/public-api"
    }
  }
}
```

## Troubleshooting

### "Unauthorized" Error

- Run `/mcp`, choose **aidelly → Authenticate**, and sign in again (the token may have expired)
- Confirm your Aidelly plan includes API access

### "Forbidden" Error

- Make sure the workspace Claude is using is one your Aidelly account can access
- Ask Claude to list your workspaces and pick the right one

### Rate Limit Exceeded

- The server allows 120 tool calls per minute per signed-in user
- Retry after a few seconds with exponential backoff

### Platform-Specific Issues

- **Instagram/TikTok deletion:** These platforms don't allow post deletion via API
- **LinkedIn org routing:** Double-check that the author target matches your account type (member vs. organization)
- **Text too long:** Verify text length against platform limits in the skill documentation

## API Endpoints

The plugin connects to `https://app.aidelly.ai/api/mcp/public-api` (Aidelly's MCP HTTP endpoint).

**Authentication:** OAuth 2.1 (PKCE + dynamic client registration), discovered from the server's `.well-known/oauth-protected-resource` metadata. Tool calls without a token return `401` with a `WWW-Authenticate` challenge, which starts the sign-in.

**Tools exposed by the server:**

- `aidelly_create_post` – Instant post publish
- `aidelly_create_scheduled_post` – Schedule a post
- `aidelly_list_pending_approvals` – Check pending approvals
- Approving or rejecting posts happens in the Aidelly app; the hosted server does not expose approval actions
- `aidelly_get_analytics_summary` – Pull engagement metrics
- `aidelly_get_post` – Get post details
- `aidelly_upload_media` – Upload image/video
- [Full list of available tools](./skills/aidelly-social/SKILL.md)

## Release Notes

When bumping version in `.claude-plugin/plugin.json` and README:

```
## Version 0.3.3

- README states in plain words what the server's tools can publish, send, delete, spend and change access to

## Version 0.2.2

- Uses the renamed tool IDs (for example `aidelly_create_content_automation`); the old IDs stay callable as hidden aliases
- The approval workflow approves in the Aidelly app, because the hosted server does not expose approval actions

## Version 0.2.1

- Adds `privacyPolicyUrl` (https://www.aidelly.ai/privacy-policy) to plugin.json

## Version 0.2.0

- `.mcp.json` declares `"type": "http"` so Claude Code loads the remote server
- Sign-in is OAuth only; no credentials are read from the user's machine
- Adds a 512×512 listing icon

## Version 0.1.0

**Initial release**
- Create, schedule, and publish posts across multiple platforms
- Approval workflow integration
- Analytics summary pull
- Media upload support
- 11 platforms supported
```

## Support

- **Issues:** https://github.com/Aidelly/claude-plugin/issues
- **Docs:** https://docs.aidelly.ai
- **Email:** support@aidelly.ai

## License

[License TBD – check Aidelly open-source policy]

## Maintainers

- Aidelly Team (@aidelly)

---

**Last updated:** 2026-12-14  
**Plugin version:** 0.3.3  
**MCP protocol version:** 2024-11-05+
