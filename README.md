# Roshambo

Paper-scissors-rock and beyond: a static web app for generalized roshambo games with any odd number of objects (3 to 25), defined in Markdown. Full spec: [requirements.MD](requirements.MD).

## Stack

Astro 7 (static output), Tailwind CSS 4, TypeScript, Vitest 5. Deployed to Cloudflare Pages.

## Develop

Requires Node 22.23.4+ (pinned in `.node-version`).

```sh
npm install
npm run dev        # local dev server
npm test           # Vitest suite
npm run build      # tests, then static build into dist/
npm run preview    # serve dist/ locally
```

## Deploy (Cloudflare Pages)

Pushing to `main` triggers a build. Project settings:

| Setting | Value |
| --- | --- |
| Framework preset | Astro |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Node version | from `.node-version` (or set `NODE_VERSION` to the same value) |

`npm run build` runs the tests first, so a failing test blocks the deploy.
