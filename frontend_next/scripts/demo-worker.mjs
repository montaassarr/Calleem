// Runs before `dev` and `build`. The demo build needs MSW's service worker in public/;
// any other build must not ship it, so a copy left from an earlier demo build is removed.
import { copyFileSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const target = fileURLToPath(new URL('../public/mockServiceWorker.js', import.meta.url))

if (process.env.NEXT_PUBLIC_DEMO === '1') {
  copyFileSync(fileURLToPath(import.meta.resolve('msw/mockServiceWorker.js')), target)
} else {
  rmSync(target, { force: true })
}
