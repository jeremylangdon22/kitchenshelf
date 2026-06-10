---
name: reference_test_local
description: Command to run all tests locally against the local Postgres database
type: reference
---

Run `./script/test_local.sh` from the repo root (`/Users/rebecca/work/repos/kitchenshelf`).

Runs all four test suites in order:
1. `@gourmise/ingest` unit tests (`lib/ingest`)
2. `@gourmise/inbound-email` unit tests (`job/inbound-email`)
3. `@gourmise/ui` unit tests (`lib/ui`)
4. `@gourmise/integration` integration tests — reads `DATABASE_URL` from `.env.local`

If tests fail with leftover state (duplicate key on waitlist or chef), clean up via docker:
```
docker exec gourmise-local psql -U postgres -d gourmise_local -c "
  DELETE FROM chef_setting WHERE chef_id IN (SELECT id FROM chef WHERE external_clerk_uid LIKE 'test_clerk_uid%');
  DELETE FROM chef_event   WHERE chef_id IN (SELECT id FROM chef WHERE external_clerk_uid LIKE 'test_clerk_uid%');
  DELETE FROM chef         WHERE external_clerk_uid LIKE 'test_clerk_uid%';
  DELETE FROM waitlist     WHERE email_address LIKE '%-test@gourmise.test';
"
```
