# PDF dropper bundle (Supabase C2)

Encrypted, certified PDF carrying a mounted-ISO payload that drops a signed C#
stager, which loads an in-memory credential harvester and reports to Supabase.

## Credentials

| Slot | Where | Public? |
|---|---|---|
`SUPABASE_URL` | `config.env` | yes |
`SUPABASE_KEY` (publishable) | `config.env`, `apikey` header, public URLs | yes, by design |
`DROP_KEY` | `config.env`, `X-Drop-Key` header, Edge Function secret | **no** |

The publishable key gets past the gateway; `DROP_KEY` is the actual gate. Every
keyed route (`up`, `list`, `cfg`, `p.bin`, `setup.bin`) requires it. Public
routes (`go`, `invoice.bin`, `invoice.zip`, `health`) accept the publishable key
in the query string because a browser following a PDF link sends no headers.

## 1. Supabase

```bash
supabase login
supabase link --project-ref fbvplwsgwfndyzzripfq
supabase db push
supabase secrets set DROP_KEY=<the value in config.env> \
  SUPABASE_PUBLISHABLE_KEY=sb_publishable_neFU2qDplfbc8fy2pcQQDQ_JbuT1U5n
supabase functions deploy c2 --no-verify-jwt --project-ref fbvplwsgwfndyzzripfq
