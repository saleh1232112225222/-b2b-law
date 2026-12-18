import { readFileSync } from 'node:fs'
import { resolve } from 'path'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vuetify from 'vite-plugin-vuetify'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  // التحقق من وضع البناء للجوال
  const isCapacitorBuild =
    mode === 'capacitor' ||
    process.env.VITE_BUILD_TARGET === 'capacitor' ||
    process.env.BUILD_FOR_CAPACITOR === 'true'

  const apiBase = (isCapacitorBuild
    ? process.env.VITE_API_PRODUCTION_URL
    : process.env.VITE_API_BASE_URL) || 'https://b2b-law-g2qr.onrender.com/api'
  if (isCapacitorBuild && !apiBase.startsWith('https://')) {
    throw new Error('Capacitor requires an absolute HTTPS API endpoint')
  }

  return {
    root: resolve('src/renderer'),
    cacheDir: resolve('node_modules/.vite_cache'),
    base: '/',
    build: {
      outDir: isCapacitorBuild ? resolve('dist/capacitor') : resolve('dist/web'),
      emptyOutDir: true,
      rollupOptions: {
        output: {
          manualChunks: (id) => {
            const s = String(id || '')
            if (!s.includes('node_modules')) return undefined
            if (s.includes('lucide-vue-next')) {
              const letter = s.split('/icons/')[1]?.charAt(0)
              if (s.endsWith('lucide-vue-next.js') || s.endsWith('/icons/index.js')) return 'icons-registry'
              if (!letter) return 'icons-core'
              return letter < 'g' ? 'icons-a-f' : letter < 'p' ? 'icons-g-o' : 'icons-p-z'
            }
            if (s.includes('/@vue/')) return 'vue-vendor'
            if (s.includes('vuetify')) return 'vuetify'
            if (s.includes('chart.js') || s.includes('vue-chartjs')) return 'charts'
            if (s.includes('vue-router') || s.includes('/vue/') || s.includes('pinia'))
              return 'vue-vendor'
            if (s.includes('luxon')) return 'datetime'
            return 'vendor'
          }
        }
      }
    },
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src')
      }
    },
    define: {
      __IS_WEB__: 'true',
      __APP_VERSION__: JSON.stringify(JSON.parse(readFileSync(resolve('package.json'), 'utf8')).version),
      __CAPACITOR_BUILD__: JSON.stringify(isCapacitorBuild),
      __API_BASE_URL__: JSON.stringify(apiBase)
    },
    plugins: [
      vue(),
      vuetify({ autoImport: true }),
      tailwindcss(),
      {
        name: 'production-api-origin',
        transformIndexHtml(html) {
          const origin = new URL(apiBase, 'https://app.saleh-lawyer.com').origin
          if (mode !== 'development' && !origin.startsWith('https://')) {
            throw new Error('Production API must use HTTPS')
          }
          return html.replace('https://b2b-law-g2qr.onrender.com;', origin + ';')
        }
      }
    ],
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: process.env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:8080',
          changeOrigin: true
        }
      }
    },
    test: {
      root: resolve('src/renderer'),
      environment: 'jsdom',
      globals: true,
      include: ['src/**/*.{test,spec}.{ts,js}'],
      css: { include: /\.css$/ },
      server: { deps: { inline: ['vuetify'] } }
    }
  }
})
