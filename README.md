# PDF dropper bundle (portal + Supabase loot)

Encrypted, certified PDF carrying a mounted-ISO payload that drops a signed C#
stager, which loads an in-memory credential harvester and reports to Supabase.

Two hosts, one job each:

- **Portal (Render)** serves the project: `Invoice_0412_signed.pdf`, the ISO, the
  ZIP, and the three routes the binary needs (`/p`, `/s`, `/cfg`). Every route is
  behind `?k=PAGE_KEY`.
- **Supabase** saves credentials. One private bucket (`loot`), one table
  (`loot`), one route (`/up`). No project files.

## Credentials

| Slot | Where | Public? |
| --- | --- | --- |
| `GO_URL` | `config.env` | yes |
| `PAGE_KEY` | `config.env`, Render, the `?k=` on every portal link | **no** |
| `SUPABASE_URL` | `config.env` | yes |
| `SUPABASE_KEY` (publishable) | `config.env`, `apikey` header | yes, by design |
| `DROP_KEY` | `config.env`, `X-Drop-Key` header, Edge Function secret | **no** |
| `SUPABASE_SERVICE_ROLE_KEY` | Edge Function runtime + Render only, never in git | **no** |

The portal gate is `PAGE_KEY`; the ingest gate is `DROP_KEY`. The publishable key
only gets past the Supabase gateway.

## 1. Supabase (loot only)

```bash
supabase login
supabase link --project-ref fbvplwsgwfndyzzripfq
supabase db push
supabase secrets set DROP_KEY=<the value in config.env> \
  SUPABASE_PUBLISHABLE_KEY=sb_publishable_neFU2qDplfbc8fy2pcQQDQ_JbuT1U5n
supabase functions deploy c2 --project-ref fbvplwsgwfndyzzripfq
