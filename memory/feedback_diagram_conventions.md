---
name: Postgres naming convention
description: Always call the database "Postgres" everywhere; Snowflake-managed context belongs only in CLAUDE.md architectural decisions
type: feedback
---
Refer to the database as "Postgres" everywhere — in diagrams, docs, code comments, memory files, and conversation. Never say "Snowflake Postgres". When listing both data platforms, say "Snowflake and Postgres".

The one designated place where the Snowflake-managed context is recorded is the architectural decisions section of CLAUDE.md: "**Postgres** (Snowflake-managed, not RDS) for OLTP". Nowhere else.

**Why:** The Snowflake qualifier is an implementation detail of the hosting provider, not a meaningful property of the database in day-to-day usage. It adds noise without clarity everywhere except the single architectural decision record.

**How to apply:** Any time you write about the database — new docs, diagrams, code comments, memory files — write "Postgres". If you encounter "Snowflake Postgres" in existing content, replace it.
