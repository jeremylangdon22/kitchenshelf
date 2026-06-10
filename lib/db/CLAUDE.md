# lib/db — conventions

## Schema

All tables live in the `core` schema. The `search_path` is set to `core, public` on every connection — use unqualified table names in queries.

## Clients

Two clients are exported from `@gourmise/db`:

- `getDb()` — uses `DATABASE_URL`, for all app queries
- `getPublicDb()` — uses `PUBLIC_DATABASE_URL`, for public-facing (unauthenticated) queries

Both lazy-initialize a singleton and configure SSL automatically (off for localhost, required otherwise).

## Migrations

Migrations live in `lib/db/migrations/` and follow Flyway naming conventions:

- `V{n}__{description}.sql` — versioned: run once, never modified after applying
- `R__{description}.sql` — repeatable: re-run whenever their checksum changes (used for grants, triggers, seeds)

Run locally with `./script/migrate_local.sh`. The custom runner (`src/migrate.ts`) tracks applied migrations in `public.schema_migrations`.

## Chef item promotion — already handled by the seed

`R__seed_food_items.sql` automatically promotes chef-owned items to platform items whenever the seed runs. After inserting new platform items, it loops over any chef-owned item with the same `name` and `catalog_id`, re-points all `recipe_item`, `pantry_item`, and `shop_item` references to the platform item, then deletes the chef copy.

**Never write a one-off versioned migration to do this.** Just add the item to `R__seed_food_items.sql` and run the migration — the promotion happens automatically.
