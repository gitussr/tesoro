# Tesoro

Documentation site for learning LLM engineering. Built with Astro, MDX and Tailwind CSS.

## Development

Requires Node.js 22.23.4 or newer (`.nvmrc` selects 24).

```bash
npm install
npm run dev       # local site, drafts included
npm run check     # type-check
npm run build     # production build and search index in dist/, published chapters only
npm run preview   # serve the production build
```

| Variable | Purpose |
| --- | --- |
| `SITE_URL` | Origin for canonical URLs and the sitemap. Defaults to the production domain on Vercel. |
| `SHOW_DRAFTS` | Set to `true` to include drafts in a build, for example a preview deployment. |

## Adding a chapter

1. Create `src/content/docs/<phase>/<module>/<chapter>.mdx`, using the phase and module slugs in
   `src/config/curriculum.ts`. The path becomes the URL, so do not rename a published file.
2. Fill in the frontmatter. The schema is in `src/content.config.ts`, and the build fails if it is invalid.
3. Keep `status: draft` until the chapter is reviewed: run its code, open its links and check its claims.
4. Set `status: published`.

The sidebar, homepage, roadmap and previous/next links update automatically.

Label a code fence `title="Output"` or `title="Error"` to style it as the result of the code above.
Numbered headings (`## 1.4 ...`) show the number in the phase color.

Chapters can use these components without importing them:

- Code fences, with an optional label: ` ```python title="hello.py" `
- `<Callout type="note | tip | warning" title="...">`
- `<KeyIdea>...</KeyIdea>` for one sentence worth remembering, at most once per section.
- `<Question ask="...">answer</Question>` for checkpoints. The answer is hidden until opened.
- `<Diagram code={...} caption="..." description="..." />`, where `code` is Mermaid source and
  `description` is the text alternative.
- `<Chart name="25/loss" alt="..." caption="..." />` for a picture in `src/assets/charts`. Put it directly
  after the code that draws it. `alt` says what the chart shows. The caption is optional.

## Adding a glossary term

Add an entry to `src/content/glossary/terms.yaml`. The fields are explained at the top of the file.
When you publish a chapter, point `learn` for the terms it teaches at the section that explains them.
The build fails if a link target does not exist.

## Reader progress

"Mark as complete" stores chapter IDs in the reader's browser (`localStorage`). See `src/lib/progress.ts`.
Chapter IDs are file paths, which is another reason not to rename published files.

## Search

`npm run build` runs [Pagefind](https://pagefind.app), which indexes elements marked `data-pagefind-body`.
Add `data-pagefind-ignore` to interface text that should not appear in results. The index does not exist
in `npm run dev`, so test search with `npm run build` and `npm run preview`.

## Offline reading and installing

The site is an installable app (`public/manifest.webmanifest`). After a build, `scripts/offline.mjs` lists every
file with a hash and writes `dist/sw.js` from `scripts/sw.js`. Pages that a reader opens are saved with what they
need, and `/offline` can save the whole site. Text always comes from the network when there is one. After a
deployment, the browser downloads only the saved files that changed.

There is no service worker in `npm run dev`, so test this with `npm run build` and `npm run preview`.

## Design tokens

Colors, type sizes and widths are defined in `src/styles/global.css`. Interface text is 14px Plus Jakarta Sans. The Garage uses Inter.
Chapter text is 17px on phones and 20px from 64rem (`.prose`).
