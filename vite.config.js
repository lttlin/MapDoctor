import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  // This app uses no client-side environment variables.
  envDir: false,
  envPrefix: [],
  publicDir: false,
})
