# JDE PAC website

Next.js website for the Josette Dandurand Elementary parent community. The current deployment is a clearly labelled fictional preview, with a community calendar, event guide and separate volunteer guide.

## Run locally

Use Node.js 22 in WSL for all Node and npm commands, including when this repository is stored on Windows.

```sh
cd event-site
node -p process.platform # must print linux
npm ci
npm run build
npm start -- --port 4317
```

Supply the server-side Notion environment variables below. A build needs no event content; requests without valid reader configuration show an unavailable state. Local `.env*` files remain ignored. There is no saved-content or environment-bundle fallback.

## Content flow

Selected PMS properties → materialized Notion public pages → website.

Organisers edit the existing event, activity, vendor, shift, meeting and notice records. A verified source webhook runs the publisher in the existing Vercel application. It queries only selected properties, validates the exact event/sample/visibility rules, writes native Notion tables and date mentions, and reads them back with the separate website-reader credential.

One Notion release record selects the three complete audience pages in a single property update. The reader checks page state, parent, schema, audience, content hash and selection consistency before returning component data. Existing Notion preview URLs mirror the current originals through native synced blocks. A failed or incomplete candidate is never selected. Repeated notifications re-read current source facts, and unchanged facts reuse their revision.

The public reader has read-only access to the output database and no access to the PMS. The publisher has separate source/output access and an application write allowlist. Both run server-side in the existing application; this is separation of Notion identities, not separate hosting accounts. IDs and credentials never enter client props.

The deployed channel requires **Sample + Preview**. Approved or real content fails closed; this project does not enable real publication. No rosters, contacts, application answers, finance records or transcripts are projected.

## Runtime configuration

All values are server-only configuration outside Git:

| Variable | Purpose |
| --- | --- |
| `NOTION_READER_TOKEN` | Read-only public-output credential. |
| `NOTION_PUBLIC_CONFIG` | JSON with `indexId`, `snapshotSource`, and stable `pages` (`homepage`, `visitor`, `volunteers`). Contains identifiers only, no event facts. |
| `NOTION_MATERIALIZER_TOKEN` | Publisher credential. Never used by the public reader. |
| `NOTION_PUBLISHER_CONFIG` | Public identifiers plus `eventId`, `slug`, `snapshotDatabase`, `sources` and `sourceDatabases`; source keys are `events`, `activities`, `vendors`, `shifts`, `meetings`, `notices`. |
| `NOTION_SOURCE_WEBHOOK_SECRET` | Notion verification token for `/api/notion/webhook/source`. |
| `NOTION_PUBLIC_WEBHOOK_SECRET` | Notion verification token for `/api/notion/webhook/public`. |
| `NOTION_REFRESH_SECRET` | Bearer credential for the protected recovery endpoint. |

The source subscription listens to page property/create/delete/move/restore/permission changes and data-source changes. The public subscription listens to public-page content/property/create/delete/move/restore/permission changes. Both verify the HMAC signature of the exact request bytes. Output events cannot trigger a publisher loop. A source request is acknowledged only after success; failures return 503 so Notion can retry. No external queue is required for this bounded pilot. Concurrent requests are coalesced within each running instance; immutable candidates and source/selection rechecks protect activation across instances.

For initial subscription setup only, `NOTION_SETUP_PUBLIC_KEY` can contain a base64 PEM RSA public key and `NOTION_SETUP_EXPIRES` a short-lived ISO deadline. The endpoint emits only an RSA-OAEP/SHA-256 encrypted verification challenge. The matching private key stays with the maintainer. Remove these temporary variables once the webhook secrets are configured. Never log a plaintext token.

## Public-page contract

`notion-public-contract.mjs` is the versioned native-block mapping. Public facts live in the Notion pages, not an attached JSON payload. Two-column tables use explicit field names. Repeated entries have headings and tables. Dates are native mentions with complete instants; named-zone ambiguities fail validation. Page mentions resolve only to configured public routes. External links require HTTPS and cannot carry credentials or point to private Notion pages.

| Public page | Native sections | Component data |
| --- | --- | --- |
| Visitor | Event details; At the market; Plan your visit | Event basics, introduction/entry, activities, curated vendors, navigation and optional address/map. |
| Volunteers | Event details; How to help; Ways to help | Event basics, instructions, roles, dates and places. The total is derived from role rows. |
| Homepage | Community information; Community calendar; News & coming up | Timezone, ordering link, event route, month, typed calendar/news entries, agendas and actions. |

`Name`, `Slug`, `Publication`, `Sample`, `Revision`, `Generated`, `Schema` and `Audience` describe the outputs. The release record's `Active pages` contains three native page mentions, ordered homepage / visitor / volunteers. Technical properties stay outside the parent-facing reading flow.

## Recovery and withdrawal

Normal edits need no export, content environment change or deployment. Successful public reads are cached for 30 seconds. Verified public notifications expire the cache immediately. Temporary API failures may retain an already-validated result for at most five minutes since its last successful read; after that the route shows unavailable. Known withdrawal, missing access or invalid content replaces the cached result with unavailable instead of serving an older revision.

Set the active-release record, or a stable audience entry, to **Withdrawn** to stop the preview. This pilot fails the related three-page release closed together, preventing stale homepage links to a withdrawn event. Restore **Preview** deliberately when ready. A cancelled/deleted source event also withdraws the release; it is not silently republished on the next edit.

To recover after fixing source fields or access, call `POST /api/notion/refresh` with the refresh bearer credential. `?force=true` creates and verifies fresh originals when a candidate was edited or damaged. Keep the credential out of URLs and logs. Check the release's revision and Generated value, then inspect all three public routes. Runtime logs contain outcome/revision or a generic failure code, never source payloads.

For a code rollback, select a previous **Notion-reader** deployment and retain its configuration. A pre-cutover deployment depending on the retired content bundle is not a compatible rollback. Historical Notion revisions remain available for inspection; ordinary content corrections should be made in the PMS and materialized again.

## Deployment

Vercel project: [jde-pac](https://vercel.com/atlamors-projects/jde-pac). Framework: Next.js. Node.js: 22.x. Git root directory: `event-site`. Production branch: `main`.

Configure the variables above for Production and Preview. Do not use `NEXT_PUBLIC_` variables for credentials or configuration. Pages render on demand from the public Notion release. The publisher route has a 120-second bound and bounded transport retries. This prototype collects no registrations.

Git pushes to `main` deploy automatically. For a manual deployment, run the Vercel CLI from the repository root with `--project jde-pac --scope atlamors-projects`; the configured Root Directory selects `event-site`.

The public repository includes website source, styles and public visual assets. Raw records, saved snapshots, internal scripts, review artifacts, `.env*`, `.vercel/`, dependencies and build outputs remain excluded. Do not broaden the tracked paths without reviewing them for private data and credentials.

Run `npm test` for generated-fixture tests covering projection privacy, selection, lossless native-table readback, timezone rules, zero/empty states, publication gates, incomplete writes, pagination and webhook verification. Use `npm run build` for the application check. Changes to the UI also require rendered desktop, tablet and mobile review. Workspace quota and connection access must remain available for unattended Notion writes; a successful deployment cannot override a Notion plan limit.

## Design

The homepage follows the device's light/dark preference, with a month calendar on desktop and an agenda on phones. The separate event and volunteer pages use the existing event-guide styling. All pages declare `noindex` while this is a preview.

The school logo is sourced from the [official school website](https://www.sd35.bc.ca/jde/); it is not a new PAC logo. School identity and public UI labels are part of the design. Event details, notices, meeting arrangements, vendor information and volunteer opportunities are supplied separately as content.
