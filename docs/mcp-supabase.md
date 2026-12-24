# Supabase MCP

Run queries, inspect tables, and check events directly from Claude Code — no Supabase dashboard window needed.

## What it unlocks

Once configured, you can ask things like:
- *"Show me the latest 10 events."*
- *"Did any EVT-BUS-ARR fire today?"*
- *"How many rows in people?"*
- *"What does the events_insert policy say exactly?"*

Claude runs the SQL against your project and shows the results inline.

## Setup (one-time, ~3 minutes)

### 1. Create a Personal Access Token in Supabase

Supabase Dashboard → **Account (top-right) → Access Tokens → Generate new token**.

Name it something like `claude-code-local`. Copy the token immediately — Supabase won't show it again.

Unlike the publishable or service_role keys, a PAT authenticates **you** (your Supabase user) to the Supabase Management API. The MCP uses it for cross-project operations like introspection, not for app traffic.

### 2. Find your project ref

Dashboard → **Settings → General**. "Reference ID" at the top. Looks like `abcdefghijklmnop`. Or it's the subdomain in your URL: `https://<ref>.supabase.co`.

### 3. Fill in `.mcp.json`

In the repo root, open `.mcp.json` (gitignored) and replace the two placeholders:

```json
{
  "mcpServers": {
    "supabase": {
      "command": "npx",
      "args": [
        "-y",
        "@supabase/mcp-server-supabase@latest",
        "--read-only",
        "--project-ref=abcdefghijklmnop"
      ],
      "env": {
        "SUPABASE_ACCESS_TOKEN": "sbp_..."
      }
    }
  }
}
```

### 4. Restart Claude Code

MCP servers load at startup. Exit and re-launch Claude Code in this directory. The next session will have the `supabase` MCP connected.

## Verifying it works

In a fresh Claude Code session in this repo, ask: *"Using the Supabase MCP, how many rows are in the events table?"*

Claude should respond with a number from a live query.

If it says "MCP not available" or similar:
- Check that `.mcp.json` is in the repo root (not a subdirectory).
- Check that both placeholders are replaced.
- Check `claude mcp list` from the CLI — the `supabase` entry should appear.
- Ensure Node is available on PATH (the MCP runs via `npx`).

## Why `--read-only`

The Supabase MCP supports mutations by default (INSERT/UPDATE/DELETE). `--read-only` restricts it to SELECT-only. Strongly recommended during the pilot — prevents the assistant from modifying production rows without you noticing.

If you ever want a mutation, you can either:
- Run the SQL yourself in Supabase SQL Editor.
- Temporarily remove `--read-only` from `.mcp.json`, restart Claude Code, ask for the change, verify, then put the flag back.

## Why the MCP config is gitignored

The `.mcp.json` file contains:
- Your **Personal Access Token** (full account-level access, even higher stakes than service_role).
- Your **project ref** (project identifier).

Both should stay out of git. `.mcp.example.json` is the committed template; `.mcp.json` is yours alone.

## Rotating the token

If the token leaks or you want to retire it:
1. Supabase Dashboard → Account → Access Tokens → **Revoke** the compromised one.
2. Generate a new one.
3. Update `.mcp.json` with the new value.
4. Restart Claude Code.

## Removing the MCP

Just delete `.mcp.json` and restart Claude Code. No Supabase-side cleanup needed beyond revoking the PAT.
