import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import cloudflare from '@astrojs/cloudflare';

// Webflow Cloud sets base / assetsPrefix from the environment mount path at deploy time.
export default defineConfig({
  base: process.env.COSMIC_MOUNT_PATH || process.env.PUBLIC_BASE_PATH || '',
  output: 'server',
  session: false, // no sessions: avoids needing a KV binding
  adapter: cloudflare({ platformProxy: { enabled: true }, imageService: 'passthrough' }),
  vite: { plugins: [tailwindcss()] },
});
