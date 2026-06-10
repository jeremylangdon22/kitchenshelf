---
name: replace_all substring risk
description: Never use replace_all when the old_string is a substring of a longer identifier in the same file
type: feedback
---

Never use `replace_all: true` when `old_string` could match as a substring inside a longer name in the same file. Example: replacing `extractPhotos` replace_all would also corrupt `extractPhotosFromUrl` → `extractPhotosFromPdfFromUrl`.

**Why:** replace_all does literal string substitution and will match any occurrence, including partial matches inside longer identifiers.

**How to apply:** When renaming a symbol, check whether any longer names in the file contain it as a substring. If so, use individual targeted `Edit` calls for each occurrence instead of `replace_all`.
