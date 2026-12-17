# SpecForge

**Instant, 100% Client-Side Schema & Mock Generator for API Developers.**

Paste any raw **JSON payload** or **cURL command** and immediately generate production-ready definitions across your entire stack — with **zero server uploads**, **zero tracking**, and **zero logins**:

- **TypeScript Interfaces** (optional field inference across object arrays)
- **Zod Validation Schemas** (auto-detects `uuid`, `email`, `url`, `datetime`, `int`)
- **Python Pydantic v2 Models** (automatic `snake_case` + `Field(alias=...)`)
- **Go Structs** (idiomatic `json:"...,omitempty"` tags)
- **PostgreSQL DDL** (`CREATE TABLE` with `UUID`, `TIMESTAMPTZ`, `JSONB`, `BIGINT`)
- **JSON Schema (Draft 2020-12)**
- **Realistic Mock JSON Payloads** (one-click regenerate for unit tests)

## Live Web App

Open directly in your browser (100% local execution):
https://ranxiang116-cmyk.github.io/specforge/

## Run Tests Locally

```bash
node test.mjs
```

## License

MIT
