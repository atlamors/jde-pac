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

Before building, supply the reviewed public export as `PAC_PUBLIC_CONTENT_JSON`, or place it in the ignored local file `event-site/data/public-content.json`. There is deliberately no content export or credential in this repository. A build without content stops with a setup message.

The JSON contains three projections: `homepage`, `visitor` and `volunteers`. The server-side loader in `event-site/lib/public-content.mjs` accepts only the fields needed by the pages. The preview requires the sample flags and rejects internal Notion links. Unknown source fields are discarded. Public information rendered into the site is visible to visitors, even though its source export is not committed to Git.

## Deployment

Vercel project: [jde-pac](https://vercel.com/atlamors-projects/jde-pac). Framework: Next.js. Node.js: 22.x. Git root directory: `event-site`. Production branch: `main`.

Set `PAC_PUBLIC_CONTENT_JSON` in Vercel for Production and Preview before deploying. Keep it server-side; do not use a `NEXT_PUBLIC_` variable. Content is read during the build, so updates require a new deployment. This prototype does not connect to the private Notion workspace or collect registrations.

Git pushes to `main` deploy automatically. For a manual deployment, run the Vercel CLI from the repository root with `--project jde-pac --scope atlamors-projects`; the configured Root Directory selects `event-site`.

The public repository includes website source, styles and public visual assets. Raw records, saved snapshots, internal scripts, review artifacts, `.env*`, `.vercel/`, dependencies and build outputs remain excluded. Do not broaden the tracked paths without reviewing them for private data and credentials.

## Design

The homepage follows the device's light/dark preference, with a month calendar on desktop and an agenda on phones. The separate event and volunteer pages use the existing event-guide styling. All pages declare `noindex` while this is a preview.

The school logo is sourced from the [official school website](https://www.sd35.bc.ca/jde/); it is not a new PAC logo. School identity and public UI labels are part of the design. Event details, notices, meeting arrangements, vendor information and volunteer opportunities are supplied separately as content.
