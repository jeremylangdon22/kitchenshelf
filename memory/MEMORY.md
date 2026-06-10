# Memory Index

## User
- [Rebecca](~/.claude/projects/-Users-rebecca-work-repos-kitchenshelf/memory/user_rebecca.md) — experienced engineer, AWS/Snowflake/Node background, cost-conscious, thinks through architecture before building

## Feedback
- [Use /safe-researcher for research](feedback_safe_researcher.md) — spawn for any non-trivial lookup (internal or external) to keep context lean
- [No DB access in app/www](feedback_no_db_in_app.md) — apps are pure rendering layers; all data access goes through the API, no exceptions
- [Discuss before coding](feedback_discuss_before_coding.md) — wait for explicit sign-off before touching files; don't jump to edits mid-discussion
- [Explore before acting](feedback_explore_before_acting.md) — never research or make changes until the full problem space is talked through
- [Confirm before each step](feedback_pace.md) — always stop and confirm before next step; single-line CLI commands for CloudShell
- [replace_all substring risk](feedback_replace_all_substrings.md) — never use replace_all when old_string is a substring of a longer identifier in the same file
- [PR workflow](feedback_pr_workflow.md) — feature branches + squash merge PRs; /ultrareview after CI replaces inline /code-reviewer; never commit directly to main
- [Pre-commit checklist](feedback_check_ci.md) — ALWAYS run /need-events → /need-tests → /run-tests → /need-docs → /check-ci before every commit, no exceptions
- [Always OpenTofu](feedback_always_opentofu.md) — never offer "manual vs IaC"; always write the OpenTofu config, no exceptions
- [MCP config location](feedback_mcp_config.md) — CLI reads .mcp.json (not mcpServers in .claude/settings.json); use `claude mcp add --scope project`
- [Review diff before committing](feedback_review_diff.md) — show git diff and get user sign-off before running pre-commit checklist
- [Run commands autonomously](feedback_run_commands.md) — run all shell commands without asking; only stop when behavior needs checking in the app
- [Invoke /post-prod after prod release](feedback_post_prod.md) — always invoke /post-prod after pushing a prod tag to surface backwards-compat cleanup items
- [Postgres naming](feedback_diagram_conventions.md) — always "Postgres" everywhere; Snowflake-managed context belongs only in CLAUDE.md architectural decisions
- [Vercel build setup](feedback_vercel_build.md) — @gourmise/ui has no build step; transpilePackages handles it in consumers
- [Workflow changes](feedback_workflow_changes.md) — verify package manager in CI workflows matches repo before committing
- [Flyway repair](feedback_flyway_repair.md) — never run $FLYWAY repair before migrate; silently prevents R__ re-runs
- [DB user naming](feedback_db_user_naming.md) — all Postgres users use `snowflake_` prefix: snowflake_admin, snowflake_app, snowflake_public, snowflake_readonly
- [Tag breaking API changes](feedback_tag_breaking_api_changes.md) — tag prod release whenever tRPC procedures are added/removed, until Vercel waits for Lambda
- [Backwards compatibility](feedback_backwards_compat.md) — all schema/API changes must be additive first; flag and stop if a change would break running code
- [Restart API server after changes](feedback_restart_api.md) — API does not hot-reload; remind user to restart after code changes before smoke testing
- [Rebuild @gourmise/ingest after changes](feedback_rebuild_ingest.md) — ingest compiles to dist/; must run `pnpm build` in lib/ingest/ before restarting API
- [Worktree agents don't inherit session changes](feedback_subagent_worktree.md) — brief agents explicitly on any in-session renames/fixes; they start from committed HEAD

## Project
- [Vercel deploy ordering](project_vercel_deploy_ordering.md) — deferred: race condition between Lambda deploy and Vercel auto-deploy; fix requires Vercel Pro
- [Food item catalog design](project_item_catalog_design.md) — item_alias dropped (V63); synonyms are direct items; item_part for part-of-whole (egg yolk→Eggs); variant_text on recipe_ingredient; ingredient_plural_name dropped (V64)
- [reference_line UI surfacing](project_reference_line.md) — user wants to show original import line in UI; data already in recipe_item.reference_line, no schema work needed
- [Monetization model](project_monetization.md) — freemium at ~$10/month; uniform limits across recipes/references/pantry (10-15 each), import cap, 1 grocery list
- [Shop data model](project_shop_data_model.md) — agreed target schema replacing grocery_* tables: shop, shop_item, shop_item_status, collection, collection_item, collection_recipe

## Design
- [Design token decisions](design_token_decisions.md) — every naming/grouping decision from the CSS token refactor, with rationale

## Reference
- [Per-chef settings](reference_chef_settings.md) — `chef_setting` key-value table; how to add a new setting, key files, current settings
- [go.html quick-launch menu](reference_go_html.md) — browser dev menu at repo root; keep updated when adding apps, scripts, ports, or environments
- [API test setup](reference_test_setup.md) — Vitest, colocated *.test.ts files; integration tests require real Postgres
- [Local migrate command](reference_migrate_command.md) — run ./script/migrate_local.sh from repo root
- [Local integration tests](reference_test_local.md) — run ./script/test_local.sh from repo root; psql not installed, use node postgres module for manual cleanup
- [Catalog add-from-search](reference_catalog_add_from_search.md) — title-case prefill, duplicate check, coerce.number on parentId, invalidate() pattern
- [Catalog move item](reference_catalog_move_item.md) — Move to… in edit mode, updates parent_id + kind, chef-owned only

## Patterns
- [Zod output schema conventions](patterns_zod_output_schemas.md) — use z.coerce.number() for integers, z.coerce.string() for dates; postgres.js returns BigInt/Date at runtime
- [Error handling patterns](patterns_error_handling.md) — SSR try/catch in layout + root error.tsx boundary + client query error state
- [tRPC test patterns](patterns_trpc_tests.md) — appRouter.createCaller() (not createCallerFactory), auth tier contexts, provisionTestChef teardown pattern
- [Clerk token race condition retry](patterns_clerk_token_retry.md) — unauthorizedRetry in providers.tsx is intentional; Fast Refresh remounts TrpcProvider, leaving token cache cold

## Workflow diagrams
- [Pantry staple toggle](diagram_pantry_staple.md) — setItemStaple auto-provisions default pantry, upserts pantry_item.is_staple
- [Email ingest](diagram_email_ingest.md)
- [Recipe import](diagram_recipe_import.md)
- [Auth flow](diagram_auth_flow.md)
- [Deployment](diagram_deployment.md)
- [Manual recipe creation](diagram_recipe_manual_create.md)
- [Infrastructure](diagram_infrastructure.md)
- [Reference inbox](diagram_reference_inbox.md)
- [Admin workflows](diagram_admin.md)
- [Waitlist and chef onboarding](diagram_waitlist_onboarding.md)
- [Activity logging](diagram_activity_logging.md) — chef_event table, log levels, admin actor metadata, verbose gating
- [Shop (grocery list)](diagram_shop.md) — addRecipe/removeRecipe, shop_item provenance FKs, shop_item_status toggle, pantry staple merge
