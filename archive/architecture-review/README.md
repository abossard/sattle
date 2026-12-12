# Sattle week review

A static page that shows what was built in one week, where effort was wasted, and what the run cost in tokens. Each item links to its GitHub issue, commit, file or comment.

```mermaid
flowchart LR
  S["data/week-source.json<br/>curated: themes, waste, advice, tokens"] --> G["scripts/generate-review.mjs<br/>git facts in"]
  L["git log of the week"] --> G
  G --> R["public/review.json<br/>public/shots/"]
  R --> P["src/main.ts<br/>the page"]
```

- `data/week-source.json` holds the judgement. It has what was built and why (themes), waste and overdone work with evidence and a recommendation (stop, keep, change), screenshots with captions, and the token numbers.
- `scripts/week.mjs` holds the calculations. It resolves each issue, commit and file. It computes the commits and lines for each day and each area from git. It refuses Azure ids, IP addresses, e-mail addresses, local paths and paper notation in published text.
- `scripts/generate-review.mjs` is the only action. It reads git and the source, writes `public/review.json` and copies the screenshots. Git ignores both outputs.

## Local

```text
npm ci
npm run dev
npm run check
```

`npm run check` runs the tests, checks that `public/review.json` is current, type-checks and builds.

Start a server (`npx vite preview`). Then `npm run test:browser -- http://localhost:<port>/` checks the page in Chrome at 1280 and 390 px, in light and dark mode. It checks these items: one square for each commit, no horizontal scroll, links only into the repository, screenshots loaded, touch sizes, the area filter and the flow. Set `SCREENSHOT=<dir>` to save full-page screenshots. Outside macOS, set `CHROME` to the browser.

## Next week

Copy `data/week-source.json`. Change `period`, `days`, `themes`, `waste`, `overdone`, `good` and `tokens`. The generator fails on a commit outside the period, an issue without a title, a finding without evidence or recommendation, and private data in any text.

## Cloudflare Pages

`.github/workflows/architecture-review-pages.yml` runs `npm ci && npm run check` on `main`. It publishes `dist` when `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` are set as repository secrets. The page needs no functions and no secrets.

```text
npm run build
npx wrangler pages deploy dist --project-name=sattle-architecture-review
```
