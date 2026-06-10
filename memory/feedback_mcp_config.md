---
name: feedback-mcp-config
description: Claude Code CLI reads MCP servers from .mcp.json, not mcpServers in .claude/settings.json
metadata:
  type: feedback
---

Claude Code CLI ignores `mcpServers` in `.claude/settings.json`. The correct file is `.mcp.json` at the repo root, managed via `claude mcp add --scope project <name> <command> -- <args>`.

**Why:** Spent multiple sessions debugging this — the server worked fine but tools never appeared. `claude mcp list` revealed `.claude/settings.json` was never read. The CLI has its own MCP management via `claude mcp` subcommand.

**How to apply:** When adding or debugging MCP servers for this project, always use `.mcp.json`. Use `claude mcp add --scope project` to add new servers. Use `node` (not absolute nvm path) in the command so it works on any contributor's machine.
