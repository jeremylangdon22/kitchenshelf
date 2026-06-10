# Gourmise — Entity Relationship Diagram

Schema docs are generated locally via SchemaSpy. Run:

```bash
./script/schema_docs.sh
```

Then open `doc/schema/core/index.html` in your browser, or use the **schema docs** button in `go.html`.

The `core` schema contains all authenticated app tables. `public` contains unauthenticated/public-facing tables (currently just `waitlist`). See `doc/CONVENTIONS.md` for the schema boundary rules.
