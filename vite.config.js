import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig(({ mode }) => {
  const beta = mode === 'beta'
  const base = beta ? '/' : '/controle-de-treino/'
  return {
  resolve: { alias: beta ? [{
    find: /^(?:.*\/)?supabaseClient(?:\.js)?$/,
    replacement: new URL('./src/services/betaClient.js', import.meta.url).pathname,
  }] : [] },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          if (id.includes('@supabase')) return 'vendor-supabase'
          if (id.includes('recharts') || id.includes('d3-')) return 'vendor-charts'
          if (id.includes('react') || id.includes('scheduler')) return 'vendor-react'
          return undefined
        },
      },
    },
  },
  plugins: [
    react(),
    beta && {
      name: 'solo-beta',
      transformIndexHtml: html => html.replaceAll('SOLO — Treino Gamificado', 'SOLO Beta')
        .replace(/<meta property="og:(url|image)".*?>|<meta name="twitter:image".*?>/g, '')
        .replace('logo-solo512px.png', 'beta-512.png')
        .replace('</head>', '<link rel="apple-touch-icon" href="/beta-192.png"></head>'),
    },
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'masked-icon.svg'],
      manifest: {
        name: beta ? 'SOLO Beta' : 'Solo',
        short_name: beta ? 'SOLO Beta' : 'Solo',
        description: 'Sistema Tático de Treino',
        theme_color: '#000000', 
        background_color: '#000000',
        display: 'standalone',
        orientation: 'portrait',
        lang: 'pt-BR',
        icons: beta ? [192, 512].map(size => ({ src: 'beta-' + size + '.png', sizes: size + 'x' + size, type: 'image/png' })) : [
          {
            src: 'logo-solo192px.png', 
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any maskable' 
          },
          {
            src: 'logo-solo512px.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ]
      },
      // 🔥 O CÉREBRO OFFLINE COMEÇA AQUI
      workbox: {
        // Diz para o navegador fazer download e guardar todos esses tipos de arquivo:
        globPatterns: ['**/*.{js,css,html,ico,png,webp,svg,woff,woff2}'],
        // Faz a migração única do antigo autoUpdate para o fluxo de atualização com confirmação.
        importScripts: ['sw-prompt-migration.js'],
        // Se o usuário entrar numa rota que não existe offline, joga ele pro index principal:
        navigateFallback: base + 'index.html',
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'google-fonts-stylesheets',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-webfonts',
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
        // Quando você lançar uma versão nova do app, ele limpa a memória velha pra não pesar o celular do usuário:
        cleanupOutdatedCaches: true, 
      }
    })
  ],
  base,
  }
})
