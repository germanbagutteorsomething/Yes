import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.ico',
          'apple-touch-icon.png',
          'icon.svg',
          'stockfish/stockfish-19-lite-single.js',
          'stockfish/stockfish-19-lite-single.wasm',
        ],
        manifest: {
          id: './',
          name: 'SquareEight Chess',
          short_name: 'SquareEight',
          description:
            'Offline-capable Chess PWA with two-player pass-and-play and calibrated Stockfish levels.',
          theme_color: '#1C1917',
          background_color: '#F5F5F4',
          display: 'standalone',
          start_url: './',
          scope: './',
          icons: [
            {
              src: './pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: './pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: './pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,ico,png,svg,wasm,woff,woff2}'],
          navigateFallback: null,
          maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          runtimeCaching: [
            {
              urlPattern: ({request}) => request.mode === 'navigate',
              handler: 'NetworkFirst',
              options: {
                cacheName: 'html-navigation-cache',
                networkTimeoutSeconds: 3,
                expiration: {
                  maxEntries: 5,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
      // Copies src/assets into dist/ and mirrors dist/ into docs/ (preserving
      // CNAME and .nojekyll) so both GitHub Actions and /docs Pages deploys
      // always serve the latest SquareEight build.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle: {
          order: 'post',
          sequential: true,
          handler(error?: Error): void {
            if (error) {
              return;
            }
            const distDir = path.resolve(__dirname, 'dist');
            const srcAssets = path.resolve(__dirname, 'src/assets');
            const distAssets = path.resolve(distDir, 'src/assets');
            if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
              fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
            }
            // Skip mirroring in CI workflows that only upload ./dist directly
            if (process.env.GITHUB_ACTIONS === 'true') {
              return;
            }
            const docsDir = path.resolve(__dirname, 'docs');
            if (fs.existsSync(distDir) && fs.existsSync(docsDir)) {
              const preserved = new Set(['CNAME', '.nojekyll']);
              for (const entry of fs.readdirSync(docsDir)) {
                if (preserved.has(entry)) continue;
                fs.rmSync(path.join(docsDir, entry), {recursive: true, force: true});
              }
              fs.cpSync(distDir, docsDir, {recursive: true, force: true});
            }
          },
        },
      },
    ],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('/three/')) return 'vendor-three';
            if (id.includes('/firebase/')) return 'vendor-firebase';
            if (id.includes('/chess.js/')) return 'vendor-chess';
            if (id.includes('/react/') || id.includes('/react-dom/')) return 'vendor-react';
            if (id.includes('/lucide-react/')) return 'vendor-icons';
            return undefined;
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true,
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
