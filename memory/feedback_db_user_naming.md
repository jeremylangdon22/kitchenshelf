---
name: DB user naming convention
description: Postgres database users follow the snowflake_ prefix convention
type: feedback
---

All Postgres database users are prefixed with `snowflake_`: `snowflake_admin`, `snowflake_app`, `snowflake_public`, `snowflake_readonly`.

**Why:** Snowflake-managed Postgres uses this prefix for all roles; breaking the pattern creates inconsistency and confusion.

**How to apply:** Any time a new Postgres role or user is created (in scripts, migrations, or docs), use the `snowflake_` prefix — never `gourmise_`, `app_`, or an unprefixed name.
