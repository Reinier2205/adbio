import { defineConfig } from 'vite';
import { cloudflare } from '@cloudflare/vite-plugin';

export default defineConfig({
  // Without remote bindings, local runs need no Cloudflare login. The AI backup only works once deployed.
  plugins: [cloudflare({ viteEnvironment: { name: 'worker' }, remoteBindings: false })],
  environments: {
    worker: { build: { sourcemap: true } },
  },
  server: {
    host: '0.0.0.0',
  },
});
