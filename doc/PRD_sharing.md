# Sharing & Feed — Product Requirements

## Default

All recipes are **private** by default.

---

## Share to Followers (via Post)

- When a chef attaches a recipe to a post, a `recipe_share` record with `scope = feed` is created — this is what grants followers access to view and import the recipe
- The post itself is content only; access control lives in `recipe_share`
- Revoking the feed share (`revoked_at`) removes follower access even if the post still exists
- Posts older than `platform_config "post_expiry_days"` are hidden from the feed — computed at query time; changing the setting instantly applies to all posts
- When a post expires, its associated `recipe_share` (scope = feed) is automatically revoked — recipe access expires with the post
- A follower who already saved the recipe as a reference or imported it keeps their copy; only future access to the original is revoked
- Unfollow and re-follow resets `chef_follow.created_at` — access to recipes shared during the gap is lost
- Post expiry is processed by a background job that periodically sets `recipe_share.revoked_at` on expired feed shares
- Posts require body text (markdown); recipe attachment is optional
- Posts can include photos

---

## Share to Specific Users

- User can share a recipe directly with specific chefs (looked up by handle or email address)
- Recipient can view the recipe in a dedicated **Shared with Me** section in the nav
- User can **revoke** a direct share at any time
- Dates tracked: `shared_at`, `revoked_at`

---

## Importing a Shared Recipe

- Any user can **import** a recipe from the global collection (or a shared recipe) into their own collection
- Structured fields are **copied directly** — no re-parsing needed (unlike URL/file imports which go through Cortex)
- Original chef's categories are **suggested** during import review — user chooses which to adopt
- **Photos copy over** on import — recipient can delete individual photos after import
- Cook log is **never transferred** — each user's cook log is their own
- The original shared recipe is recorded as a reference (via `recipe_reference`) — traceable via the recipe's `external_uid` in the reference URL
- **Imported copies are permanent** — revoking the original share does not remove copies from recipients' collections

---

## Deferred

- Notifications when a reference recipe (including imported platform recipes) has been updated by the original author
