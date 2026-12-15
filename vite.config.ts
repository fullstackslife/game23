import { defineConfig } from 'vite'

/** GitHub Pages project sites need a repo-scoped base (e.g. `/game23/`). Set via `VITE_BASE` in CI or locally for a production-like build. */
export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
})