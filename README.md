# CaseMovers — UI preview

Design preview of the redesigned CaseMovers portal. Every page for every role, filled with sample data.
There is no backend: nothing signs in, nothing calls an API, and no real data is used.

## Run locally

```bash
npm install
npm run build
npm start          # open http://localhost:3000 — it redirects to /ui-preview
```

## Deploy on Vercel

Import this repository in Vercel and deploy. No environment variables are needed:
`.env.production` turns the preview on (`NEXT_PUBLIC_UI_PREVIEW=1`) and holds a placeholder
Firebase config so the app builds. The home page redirects to `/ui-preview`.

## Where to look

- `/ui-preview` — site map of every page, plus the role switcher ("Viewing as") in the header
- `/ui-preview/admin/custom-dashboards` — dashboard builder (full page, live preview, canvas mode)
- `/ui-preview/admin/intake-forms/c1` — intake form builder with drag and drop
- `/ui-preview/kit` — component gallery (tables, charts, loaders)
