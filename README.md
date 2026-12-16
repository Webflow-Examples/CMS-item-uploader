# Webflow CMS blog upload

A small Webflow Cloud app that lets people submit a blog post through a form. The app creates the post as a **draft** item in a Webflow CMS collection, and it keeps a log of every upload attempt and who made it. Editors then review and publish the draft in Webflow.

The app never publishes. Every item is created with `isDraft: true`, and no code calls a publish endpoint.

[![Deploy to Webflow](https://webflow.com/img/deploy-dark.svg)](https://webflow.com/dashboard/cloud/deploy?repo=https://github.com/Webflow-Examples/CMS-item-uploader)

## What it does

- A form at `/` that matches the shape of a Blogs collection: title, subheading, author (a reference to a People collection), lede, rich text body, thumbnail, reading time, summary, publish date, and slug.
- A Rich Text editor (Tiptap) with H2, H3, bold, italic, links, bullet and numbered lists, quotes, and inline images. Images need alt text.
- Image uploads to Webflow Assets. Inline images upload when they are inserted. The thumbnail uploads on submit.
- Validation in the browser and again on the server, with errors shown next to each field.
- Automatic slug and reading time. Both can be changed. If a slug is taken, the app suggests a free one.
- An upload log at `/log`, stored in Webflow Cloud SQLite. The page is not linked from the form. It is for administrators who know the URL.

## Requirements

- Node.js 22.12 or later and npm
- A Webflow site with Webflow Cloud
- A Webflow Data API token with the scopes `cms:read`, `cms:write`, `assets:read`, and `assets:write`
- A blog collection and a people collection. The field slugs must match the ones in `src/lib/webflow.ts` (see "Use it with your own collection")

## Deploy

### One-click deploy

1. Click **Deploy to Webflow** above.
2. Pick the Webflow site, an app name, and the branch.
3. Open **Advanced settings**, set the mount path (for example `/blog-upload`), and add the environment variables below. Mark `WEBFLOW_API_TOKEN` as a secret.
4. Deploy. Webflow Cloud builds the app, creates the `DB` database, and runs the files in `migrations/`.

The deploy button needs a public GitHub repository. To deploy your own copy, fork the repo and change the `repo=` value in the button link to your fork's URL.

### Deploy with the CLI

```bash
npm install -g @webflow/webflow-cli
webflow auth login
webflow cloud deploy
```

Then add the environment variables in the Webflow dashboard: the app's environment, **Environment Variables**. Changes take effect on the next deploy.

To deploy on every push, connect the repository in the Webflow Cloud project settings (**Settings**, **Git**).

## Environment variables

| Name | Required | Description |
|---|---|---|
| `WEBFLOW_API_TOKEN` | Yes | Data API token. Mark it as a secret. Used only on the server. |
| `WEBFLOW_SITE_ID` | Yes | The Webflow site that holds the collections. |
| `WEBFLOW_BLOGS_COLLECTION_ID` | Yes | The collection that receives the drafts. |
| `WEBFLOW_PEOPLE_COLLECTION_ID` | Yes | The collection that fills the author dropdown. |
| `CMS_ITEM_URL_TEMPLATE` | No | Link to a draft in the CMS editor. Placeholders: `{siteId}`, `{collectionId}`, `{itemId}`. Leave it empty to show no link. |
| `ALLOWED_EMAIL_DOMAIN` | No | Accept only this email domain, for example `example.com`. Empty accepts any domain. |

`.env.example` lists all of them. Never commit real values. Do not give the token an Astro `PUBLIC_` prefix, because Astro puts `PUBLIC_*` values into browser JavaScript.

## Local development

```bash
npm install
cp .env.example .dev.vars    # then add your token and IDs
npm run db:migrate:local     # creates the local log table
npm run dev                  # http://localhost:4321
```

`.dev.vars` is gitignored. Restart the dev server after you change it.

## Project layout

- `src/pages/index.astro`: the form, the editor, and the browser-side checks
- `src/pages/log.astro`: the upload log, with filters and pages
- `src/pages/api/people.ts`: lists authors from the people collection
- `src/pages/api/images.ts`: uploads one image to Webflow Assets
- `src/pages/api/slug-check.ts`: checks whether a slug is free and suggests another one
- `src/pages/api/submit.ts`: validates, uploads the thumbnail, sanitizes the body, creates the draft, and writes the log row
- `src/lib/webflow.ts`: every Webflow Data API call, plus the field mapping
- `src/lib/sanitize.ts`: the allowlist sanitizer for the rich text body
- `src/lib/shared.ts`: validation rules used by both the browser and the server
- `src/lib/log.ts`: reads and writes the log table
- `migrations/`: SQLite migrations, applied on each deploy
- `wrangler.json`: declares the `DB` SQLite binding

## How it works

**Server-side API calls.** The browser never calls the Webflow API and never sees the token. All calls go through the routes in `src/pages/api/`.

**Images.** The server computes the file's MD5 hash and calls `POST /v2/sites/{site_id}/assets`. It then uploads the bytes to the returned `uploadUrl`, with the `uploadDetails` fields as form fields. JPG, PNG, WebP, and GIF are accepted, up to 4 MB, which is Webflow's limit for image assets. The limits are checked in the browser and on the server.

**Rich text.** The server does not trust the HTML from the browser. It keeps only these tags: `h2 h3 h4 p br ul ol li blockquote a strong em figure figcaption img`. It removes every other tag, all `class` and `style` attributes, and the content of scripts, styles, iframes, and tables. Links must use `http`, `https`, or `mailto`. An image `src` must be a Webflow asset URL. Images are wrapped in `<figure>`.

**Creating the draft.** The server calls `POST /v2/collections/{collection_id}/items` with `isDraft: true` and `isArchived: false`. No locale is given, so the item is created in the site's primary locale.

**Identity.** The submitter types an email. The browser remembers it in `localStorage`. **The email is self-declared and is not proof of identity.** It is used only to attribute uploads in the log. Put the app behind your SSO (for example Okta) to control who can use it. The email is separate from the author field, which is the byline.

**Log.** The log keeps one row per attempt, success or failure. Each row has the date, submitter email, title, slug, author ID, item ID, status, a short error, and the uploaded asset IDs. It never stores the body HTML, tokens, or file bytes.

**Admin access to the log.** `/log` has no link in the app, but anyone who can reach the app can open it. To limit it to administrators, protect the `/log` path in your SSO, or add a check in `src/pages/log.astro`.

## Use it with your own collection

1. Find your collection's field slugs and types with `GET /v2/collections/{collection_id}`.
2. Update `createDraftItem` in `src/lib/webflow.ts` so the `fieldData` keys match your slugs.
3. Update `PostInput` and `validatePost` in `src/lib/shared.ts` for your required fields.
4. Add or remove the matching inputs in `src/pages/index.astro`, and read them in `src/pages/api/submit.ts`.
5. Set the site and collection IDs in the environment variables.

Value formats the API expects:

- **PlainText:** a string
- **RichText:** an HTML string
- **Number:** a number
- **DateTime:** an ISO 8601 string
- **Reference:** the referenced item ID
- **Image:** `{ fileId, url, alt }`

### Option fields

The Webflow API takes an Option field's **option ID**, not its label. To add an Option field, read its option IDs from the collection schema (`fields[].validations.options`), add them to the app as `{ id, name }` pairs, show `name` in a dropdown, and send `id`. If someone renames or recreates an option in Webflow, its ID can change, so check the IDs again after schema changes.

## Database migrations

Add a new numbered `.sql` file in `migrations/` for each schema change. Never edit or delete a migration that has already been deployed.

## Licensing

This project is licensed under the MIT License. See `LICENSE`. Copyright (c) 2026 Webflow, Inc.

## Changelog

### 0.1.0 (2026-12-16)

- First release: the blog post form, rich text editor, image uploads, draft creation, and the upload log.
- Tested against a live Blogs collection: draft creation, inline and thumbnail images, and the slug conflict check.
