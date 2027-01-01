# Scrying Glass adventure repository

A small service that lets Scrying Glass users publish their adventures (`.sgpack` files) and download other GMs'
ones. It keeps the S3 keys and the catalog; the app moves the files straight to and from S3 by short-lived
presigned links, so the service itself carries no big traffic.

[Русская версия](README.ru.md)

## How it works

- **Authors** are key pairs (Ed25519) the app makes on the first publish. Every write request is signed; the public
  key is the author's id. No accounts, no passwords.
- **An adventure in the repository** is «author + adventure id». The same adventure published by two authors is
  two entries. A new version from the same author replaces the old one: only the current version stays in the
  bucket (and the cover in use); uploads never committed are deleted after three hours.
- **The catalog** is one JSON file in the bucket (`<prefix>catalog.json`), kept in memory by the service, so it runs
  as **exactly one replica**.
- **Files** are at `<prefix>packs/<author>/<id>/<version>.sgpack` (and `.jpg` covers). The bucket stays private:
  downloads go by presigned links too.

## Signed rules updates

The read-only route `GET /api/v1/system-updates/<build>` serves an operator-managed object at
`<prefix>system-updates/<build>.sgmodule` from the existing private bucket. The signing tool prints the object
key without the bucket prefix. The build identifier is 64 lowercase hexadecimal characters. A missing object
returns HTTP 204. The server limits packages to 32 MiB and rate limits requests per client address.

Only deploy files signed offline for that exact application build. Keep the private key off the server.
Author uploads and repository admin actions cannot publish code to this route. The client verifies the
signature with the public key embedded at build time. See [the maintainer guide](../docs/system-modules.ru.md).

## Player relay prototype

The relay serves one explicitly shared character and stores advancement requests in SQLite. The player's browser can
send a draft while the GM app is closed. When the GM reconnects over WebSocket, the request appears in the review
panel and the approved sheet is published back to the browser. The private link grants access to the shared sheet.

Build the app and install the server dependencies with `npm run build` and `npm ci --prefix server`. Set
`SG_RELAY_KEY` to a random base64url secret of at least 32 characters and `SG_RELAY_DB` to a persistent SQLite path, then
run `npm --prefix server run relay`. It defaults to `127.0.0.1:47830`. Launch the GM app with the same secret,
`SG_RELAY_URL=http://127.0.0.1:47830`, `SG_RELAY_VAULT` set to the absolute vault path and `SG_RELAY_CARD` set to the
card ID. Copy the remote sheet link from the right-click menu for that player.

For testing from different networks, put the relay behind an HTTPS endpoint that forwards WebSocket upgrades.
`SG_RELAY_HOST` and `SG_RELAY_PORT` configure the listener. The prototype exposes the sheet for reading and accepts
advancement drafts.

## API (v1)

| Request | |
|---|---|
| `GET /api/v1/catalog` | the catalog of adventures; `?kinds=adventure,system,bestiary` — those kinds (`kind: "system"` / `"bestiary"`, `features: ["systems", "bestiaries"]`); `?kinds=all` — adventures and systems, as the app 0.59 asks |
| `GET /api/v1/packs/<author>/<id>` | 302 to the current version (counts a download) |
| `GET /api/v1/covers/<author>/<id>` | 302 to the cover |
| `POST /api/v1/publish` (signed) | asks to publish; answers with upload links |
| `POST /api/v1/commit` (signed) | the files are uploaded: put the version into the catalog |
| `POST /api/v1/unpublish` (signed) | the author takes an adventure down |
| `POST /api/v1/report` | a complaint about an entry, anyone may send one: `{"author":"…","id":"…","reason":"rights\|content\|broken\|other","text":"…"}`; one per address and entry (the address is kept only as a hash) |
| `GET /api/v1/admin/reports` | the admin: entries with complaints (`Authorization: Bearer <ADMIN_TOKEN>`) |
| `POST /api/v1/admin/remove` | the admin removes an entry: `Authorization: Bearer <ADMIN_TOKEN>`, body `{"author":"…","id":"…"}`; it stays blocked (`"block": false` — just removed) |
| `POST /api/v1/admin/dismiss` | the admin dismisses the complaints about an entry: `{"author":"…","id":"…"}` |
| `GET /api/v1/admin/blocked` | the admin: blocked entries |
| `POST /api/v1/admin/unblock` | the admin lifts a block: `{"author":"…","id":"…"}` — the author may publish it again |
| `GET /healthz` | liveness |

## Installing with Helm

What the service needs:

1. **An S3 key** with read, write and delete rights on the bucket (only on it). Presigned URLs must work — MinIO,
   Ceph RGW, Garage, SeaweedFS and AWS all have them.
2. **The S3 address reachable by the users' apps** (`s3.publicEndpoint`): presigned links point there. If the
   service reaches S3 by an inner address, set it as `s3.endpoint`.
3. **A host** for the ingress with TLS.

```sh
kubectl create secret generic sg-repo-keys \
  --from-literal=S3_ACCESS_KEY=… \
  --from-literal=S3_SECRET_KEY=… \
  --from-literal=ADMIN_TOKEN="$(openssl rand -hex 24)"

helm install sg-repo server/chart \
  --set existingSecret=sg-repo-keys \
  --set s3.endpoint=https://rfs3.sbin.ru \
  --set s3.bucket=<bucket> \
  --set ingress.host=<host> \
  --set ingress.className=<class> \
  --set 'ingress.annotations.cert-manager\.io/cluster-issuer=<issuer>'
```

Check: `curl https://<host>/api/v1/catalog` answers `{"api":1,…,"entries":[]}`.

The other settings are in [`chart/values.yaml`](chart/values.yaml): the largest pack (`limits.maxPackMb`, 300 MB),
adventures per author (`limits.maxPerAuthor`), signed requests a minute from one address (`limits.ratePerMinute`),
the key prefix in the bucket (`s3.prefix`). An ingress in front of the service must pass `X-Forwarded-For`
(the rate limit counts by it).

The admin can do all of this in the app too: Settings → Community → Admin, with the admin token — the catalog then
shows complaints, the buttons to take any entry down and the blocked ones to unblock.

## Environment

| Variable | |
|---|---|
| `S3_ENDPOINT` | where the service reaches S3 |
| `S3_PUBLIC_ENDPOINT` | where the apps reach S3 (empty — the same) |
| `S3_REGION` | `us-east-1` by default |
| `S3_BUCKET`, `S3_PREFIX` | the bucket and the prefix of the repository's keys |
| `S3_ACCESS_KEY`, `S3_SECRET_KEY` | the S3 key |
| `ADMIN_TOKEN` | the admin's token (empty — no admin calls) |
| `TELEGRAM_BOT_TOKEN` | a bot token; set both to get a Telegram message on every new publish |
| `TELEGRAM_CHAT_ID` | the chat to send new-pack notifications to |
| `MAX_PACK_MB`, `MAX_PER_AUTHOR`, `RATE_PER_MINUTE` | limits |
| `TRUST_PROXY` | `false` — don't read `X-Forwarded-For` |
| `PORT` | 8080 |

## The image

`ghcr.io/pivnoebidlo/scrying-glass-repo` is built by GitHub Actions (`.github/workflows/repo-image.yml`): the tag
`repo-v<version>` makes the image `<version>`, which the chart's `appVersion` points to. The first time, make the
package public in GitHub (Packages → scrying-glass-repo → Package settings → Change visibility).

By hand: `docker build -f server/Dockerfile -t scrying-glass-repo .` (from the repository root: the image takes the
shared protocol `src/shared/repo.ts`). Node 24, no dependencies.

## Locally

```sh
S3_ENDPOINT=http://127.0.0.1:9000 S3_BUCKET=test S3_ACCESS_KEY=… S3_SECRET_KEY=… node server/src/main.ts
```

Then in the app: Settings → Community → Add a repository, address `http://127.0.0.1:8080`. Tests: `npm test` (the service
with an in-memory bucket, `tests/repo.test.ts`).
