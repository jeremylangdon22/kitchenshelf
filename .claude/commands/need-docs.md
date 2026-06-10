---
name: need-docs
description: Review changes and determine whether memory diagrams or doc/ files need updating before committing
context: fork
---

Before a commit and/or push, review each of the following and update as needed.

## 1. `memory/` — Mermaid sequence diagrams

Run `git diff HEAD` to see what changed. For each significant workflow added or modified, add or update a diagram in `memory/`.

Each diagram file must follow this structure:
1. Frontmatter with `title` and `updated` fields
2. A `# Title` heading
3. A short summary paragraph (2–4 sentences) describing the workflow in plain English — who does what, how it starts, and how it ends
4. The Mermaid diagram block
5. Supporting tables and notes (key files, limitations, etc.)

Use "Postgres" not "Snowflake Postgres" in diagram participant labels.

### Best practices

1. **Keep diagrams focused** — one workflow per diagram, max ~15 messages per `sequenceDiagram`. Split complex flows into separate diagrams.
2. **Avoid redundancy** — don't repeat the same steps across multiple diagrams; cross-reference instead.
3. **Clear flow direction** — label arrows and return values; make it obvious what data is moving and in which direction.

## 2. `doc/` — all documentation files

Run `git diff HEAD` to understand what changed. Then list all `.md` files in `doc/` and read each one's title and top-level headings to understand its scope.

For each changed area in the diff, ask: does this change affect the accuracy of any doc in `doc/`? Consider:

- **Schema changes** (new tables, columns, renamed fields) → ERD.md and any PRD_*.md that describes those entities
- **New or changed product behavior** → the relevant PRD_*.md file(s)
- **New or changed architecture** → the relevant *_ARCHITECTURE.md file(s)
- **New naming conventions, column patterns, code style decisions** → CONVENTIONS.md
- **New test layers, packages, or patterns** → TESTING_ARCHITECTURE.md
- **Deployment, workflow order, or environment config changes** → CICD_ARCHITECTURE.md
- **Dev setup changes** (new deps, env vars, scripts) → SETUP.md
- **New feature areas with no existing doc** → consider whether a new doc is warranted

Do not limit yourself to the categories above — if a change makes any doc inaccurate or incomplete, update it. The goal is that someone reading `doc/` after this commit gets an accurate picture of the system.

## 3. SchemaSpy — database schema documentation

Run `git diff HEAD` and check whether any migration files changed (files under `db/migration/`). If any migrations were added or modified, SchemaSpy docs are stale and need to be regenerated. Tell the user to run:

```
./script/schema_docs.sh
```

---

After reviewing, report:
- Which `memory/` diagrams were added or updated (or "none needed")
- Which `doc/` files were added or updated (or "none needed")
- Whether SchemaSpy needs to be run (or "no migration changes")
