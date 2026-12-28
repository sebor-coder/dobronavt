import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const rawBase = process.env.VITE_BASE_PATH || '/';
const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
const isOfflineFull = process.env.VITE_PWA_MODE === 'offline-full';

export default defineConfig({
  base,
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null,
      includeAssets: ['icons/*.png', 'robots.txt'],
      manifest: {
        name: 'Добронавт',
        short_name: 'Добронавт',
        description: 'Интерактивный космический мир для юного исследователя и папы',
        lang: 'ru',
        display: 'standalone',
        orientation: 'landscape',
        background_color: '#0B1128',
        theme_color: '#0B1128',
        start_url: base,
        scope: base,
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: 'icons/icon-512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        clientsClaim: true,
        skipWaiting: true,
        cleanupOutdatedCaches: true,
        navigateFallback: isOfflineFull ? 'index.html' : null,
        globPatterns: isOfflineFull
          ? ['**/*.{js,css,html,ico,png,svg,webp,woff2,ktx2,mp3,ogg}']
          : ['**/*.{woff2,svg}'],
        maximumFileSizeToCacheInBytes: isOfflineFull ? 8 * 1024 * 1024 : 3 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: ({ request }) => request.mode === 'navigate',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'dobronavt-pages',
              networkTimeoutSeconds: 3,
              expiration: { maxEntries: 10 },
            },
          },
          {
            urlPattern: ({ url }) => url.pathname.includes('/assets/'),
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'dobronavt-assets',
              expiration: { maxEntries: 80, maxAgeSeconds: 14 * 24 * 3600 },
            },
          },
          {
            urlPattern: ({ url }) => url.pathname.includes('/textures/'),
            handler: isOfflineFull ? 'CacheFirst' : 'NetworkFirst',
            options: {
              cacheName: 'dobronavt-textures',
              networkTimeoutSeconds: 4,
              expiration: { maxEntries: 60, maxAgeSeconds: 30 * 24 * 3600 },
            },
          },
          {
            urlPattern: ({ url }) => url.pathname.includes('/audio/'),
            handler: isOfflineFull ? 'CacheFirst' : 'NetworkFirst',
            options: {
              cacheName: 'dobronavt-audio',
              networkTimeoutSeconds: 4,
              expiration: { maxEntries: 120, maxAgeSeconds: 30 * 24 * 3600 },
              rangeRequests: true,
            },
          },
        ],
      },
    }),
  ],
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks: {
          'three-vendor': ['three', '@react-three/fiber', '@react-three/drei'],
          'ui-vendor': ['framer-motion', 'lucide-react', 'zustand'],
        },
      },
    },
  },
  server: {
    host: true,
    port: 5173,
  },
});
