import { defineConfig } from 'astro/config'
import tailwind from '@astrojs/tailwind'
import sitemap from '@astrojs/sitemap'
import robotsTxt from 'astro-robots-txt'
import keystatic from '@keystatic/astro'
import node from '@astrojs/node'
import react from '@astrojs/react'
import markdoc from '@astrojs/markdoc'

// https://astro.build/config
export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  site: 'https://sendimax.com',
  integrations: [
    keystatic(),
    tailwind(),
    sitemap(),
    robotsTxt(),
    react(),
    markdoc(),
  ],
  vite: {
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('@keystatic/core')) {
              return 'keystatic'
            }
            if (id.includes('@astrojs/react')) {
              return 'react'
            }
          },
        },
      },
    },
  },
})
