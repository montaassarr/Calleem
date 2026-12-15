// Runs before `dev` and `build`. The demo build needs MSW's service worker in public/;
// any other build must not ship it, so a copy left from an earlier demo build is removed.
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const target = fileURLToPath(new URL('../public/mockServiceWorker.js', import.meta.url))

if (process.env.NEXT_PUBLIC_DEMO === '1') {
  // MSW's worker unregisters itself when the last page closes. With one tab that is every full page
  // load, and the next page can then start without it and be reloaded, which resets the sample data.
  const source = readFileSync(fileURLToPath(import.meta.resolve('msw/mockServiceWorker.js')), 'utf8')
  const unregisters = 'if (remainingClients.length === 0)'
  if (!source.includes(unregisters)) throw new Error('mockServiceWorker.js changed: review scripts/demo-worker.mjs')
  writeFileSync(target, source.replace(unregisters, 'if (false)'))
} else {
  rmSync(target, { force: true })
}
