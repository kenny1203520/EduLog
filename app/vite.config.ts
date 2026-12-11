import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'
import path from 'path'
import pkg from './package.json' with { type: 'json' }
import { buildHttpsOptions, buildSecurityHeaders, parseAllowedHosts } from './vite.security.ts'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Dev/preview server settings: the repo-root .env (shared with Docker Compose),
  // overridden by app/.env*, overridden by the shell.  Only VITE_* keys reach the
  // browser bundle; the EDULOG_* keys here configure this Node process only.
  const env: Record<string, string | undefined> = {
    ...loadEnv(mode, path.resolve(import.meta.dirname, '..'), ''),
    ...loadEnv(mode, import.meta.dirname, ''),
    ...process.env,
  }
  const allowedHosts = parseAllowedHosts(env.EDULOG_ALLOWED_HOSTS)
  const securityHeaders = buildSecurityHeaders(env)
  const https = buildHttpsOptions(env)

  return {
    plugins: [
      vue(),
      VitePWA({
        registerType: 'autoUpdate',
        devOptions: {
          enabled: true
        },
        includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
        workbox: {
          // Rendered per deployment by the nginx entrypoint; a precached copy would go stale.
          globIgnores: ['**/runtime-config.js', '**/robots.txt', '**/sitemap.xml'],
          // Server routes reached by top-level navigation (OAuth/identity callbacks,
          // email confirmation, Supabase gateway) must hit the network, not the SPA shell.
          navigateFallbackDenylist: [/^\/api\//, /^\/auth\/v1\//, /^\/healthz$/],
        },
        manifest: {
          name: 'EduLog',
          short_name: 'EduLog',
          description: 'Report writing, attendance and scheduling for tutors and teaching teams.',
          theme_color: '#0F766E',
          background_color: '#ffffff',
          display: 'standalone',
          icons: [
            {
              src: 'pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png'
            },
            {
              src: 'pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png'
            }
          ]
        }
      })
    ],
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version)
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, './src'),
      }
    },
    server: {
      ...(allowedHosts === undefined ? {} : { allowedHosts }),
      ...(https === undefined ? {} : { https }),
      headers: securityHeaders,
      proxy: {
          "/api": {
          target: env.EDULOG_API_DEV_TARGET || 'http://localhost:3000',
          changeOrigin: true,
          ws: true,
          secure: false,
          },
      },
    },
    preview: {
      ...(allowedHosts === undefined ? {} : { allowedHosts }),
      ...(https === undefined ? {} : { https }),
      headers: securityHeaders
    }
  }
})
