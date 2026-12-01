import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  // Assets are imported from /assets by the game code, so only what is used gets shipped.
  publicDir: false,
  server: {
    host: process.env.HOST || 'localhost',
    port: Number(process.env.PORT) || 5173,
    strictPort: !!process.env.PORT,
  },
  build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 2000 },
})
