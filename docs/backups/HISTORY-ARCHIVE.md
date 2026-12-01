# Permanent history archive

`dynamo:history:permanent` is the oracle's permanent record. New proposals are appended. The migration and the steady-state archiver copy older records to object storage and only then trim them from Redis. A failed copy leaves the list untouched.

This does not change the weekly RDB job. Archive objects live under `dynamo/history/permanent/`. The weekly job only deletes its own `chrono-redis/` RDB keys.

## Bucket

The Railway bucket display name is `chrono-redis-backups` on the `blurrn-mcp` project. That display name is not the S3 API name. The API name is the value of `BUCKET` or `AWS_S3_BUCKET_NAME` (the display name plus Railway's suffix). Do not point the client at `RAILWAY_BUCKET_NAME`.

The `mcp` service does not have these variables yet. Until it does, pushes still append and nothing is trimmed.

Railway exposes the credentials under two sets of names. Either set is enough. The AWS names win when both are present.

| AWS SDK names (`railway bucket credentials`) | Bucket variable reference |
| --- | --- |
| `AWS_ENDPOINT_URL` | `ENDPOINT` |
| `AWS_ACCESS_KEY_ID` | `ACCESS_KEY_ID` |
| `AWS_SECRET_ACCESS_KEY` | `SECRET_ACCESS_KEY` |
| `AWS_S3_BUCKET_NAME` | `BUCKET` |
| `AWS_DEFAULT_REGION` | `REGION` |
| `AWS_S3_URL_STYLE` | (not a reference; default `virtual`) |

`railway bucket credentials` prints `AWS_*=...` lines. Do not commit those values and do not reset the credentials. Current Railway buckets use virtual-hosted URLs, region `auto`, and an endpoint such as `https://t3.storageapi.dev`. The credentials tab is the source for the URL style if this bucket was created before that default.

On the `mcp` service, add variable references to the `chrono-redis-backups` bucket (the AWS SDK preset, or the five reference names). Deploy that configuration before `--apply`.

## Layout

Chunks are sequential NDJSON, 10,000 records except a shorter final chunk that brings the Redis tail down to 20,000. Each line is the raw Redis record. `manifest.json` lists every chunk in order with its sha256. `chainSha256` is the sha256 of those `seq:count:sha256` lines, so a swapped or edited chunk breaks the manifest. Each chunk file and its `manifests/000001.json` sidecar are immutable: a different body for the same key aborts the run.

```
dynamo/history/permanent/manifest.json
dynamo/history/permanent/chunks/000001.ndjson
dynamo/history/permanent/manifests/000001.json
dynamo/history/permanent/backups/<run-id>/parts/000001.ndjson
dynamo/history/permanent/backups/<run-id>/manifest.json
dynamo/history/permanent/backups/<run-id>/key.dump    # only with --dump
```

`--apply` first writes a windowed full export of the list (and a Redis `DUMP` only when `--dump` is passed; that loads the serialized key into memory). It sets `dynamo:history:permanent:total` from `LLEN` only when that key is absent, then verifies each chunk's bytes, count, and sha256 against the Redis prefix. `LTRIM` runs in the same transaction as the archived-count update, and only after that verification. A second `--apply` that finds the tail already bounded and the manifest in agreement writes nothing.

After that, a push past 30,000 records archives one full chunk of 10,000 and leaves the newest 20,000. The list can sit between 20,000 and 29,999 until the next full chunk. The archiver does not start until the migration has set `dynamo:history:permanent:archived`. Without the bucket, it never trims.

`GET /history/stats` uses the counter when it exists, so the total stays exact after the trim. `GET /history/backup` streams NDJSON: archive chunks in order, then the Redis tail in pages. It refuses to answer when the counter and the archive-plus-tail do not match, instead of returning a short file that looks complete.

## Run it

Dry-run is the default. It does not upload and does not trim. Run it where `REDIS_URL` and the bucket variables are set. This repository does not run it against production.

```
cd mcp
npx tsx scripts/migrate-history-archive.ts
npx tsx scripts/migrate-history-archive.ts --apply
npx tsx scripts/migrate-history-archive.ts --apply --dump
```

The same function is `POST /history/archive/migrate` with the write API key. An empty body or `"apply": false` is a dry-run. `"apply": true` trims after verification. A proxy can time out on the full list; the script is the one to use for the live key. A killed run is safe to start again. It will not trim a prefix it cannot verify.

`node bin/backup-history.mjs` writes the NDJSON stream to `docs/backups/`. Do not commit those files. They contain proposal text.

## Size

On 1 Dec 2026 the list was 116,637 records and about 420 MB of the 624 MB Redis total. A 20,000-record tail is about `420 × 20000 / 116637` MB, roughly 72 MB, if records are similar in size. The other ~204 MB is untouched, so Redis would be about 276 MB immediately after the migration. The tail can grow by almost one more chunk before the next archive, about 36 MB, which puts this list near 108 MB and Redis near 312 MB. That is an estimate from those figures, not a measurement of the live instance. The bucket holds both the pre-trim export and the chunk archive.
