import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

/** Reads ```lang title="..."``` and exposes it to the Pre component as data-title. */
const codeTitle = {
  name: 'code-title',
  pre(node) {
    const title = this.options.meta?.__raw?.match(/title="([^"]*)"/)?.[1];
    if (title) node.properties['data-title'] = title;
  },
};

// SITE_URL sets canonical URLs and the sitemap. On Vercel the production domain is used when it is not set.
const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const site = process.env.SITE_URL || (vercelHost ? `https://${vercelHost}` : undefined);

export default defineConfig({
  site,
  trailingSlash: 'ignore',
  // The home page was tried out here first.
  redirects: { '/play': '/' },
  integrations: [mdx(), ...(site ? [sitemap()] : [])],
  markdown: {
    shikiConfig: {
      themes: { light: 'github-light-high-contrast', dark: 'github-dark-high-contrast' },
      transformers: [codeTitle],
    },
  },
  vite: { plugins: [tailwindcss()] },
});
