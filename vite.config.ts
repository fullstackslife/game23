import { defineConfig } from 'vite'

/**
 * GitHub Pages project sites need a repo-scoped base (e.g. `/game23/`). Set via `VITE_BASE` in CI or locally for a production-like build.
 * The portal build (`npm run build:portal`, mode `portal`) uses relative paths for portal uploads.
 */
export default defineConfig(({ mode }) => ({
  base: mode === 'portal' ? './' : (process.env.VITE_BASE ?? '/'),
}))
