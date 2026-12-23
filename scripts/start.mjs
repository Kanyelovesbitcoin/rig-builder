// What the two "Start on" files run: get the parts the first time, then open Rig Builder in the browser.
// It only listens on this computer, and it stops when its window is closed
import { spawnSync } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
process.chdir(root)

function stop(...lines) {
  console.log(`\n${lines.map((l) => ` ${l}`).join('\n')}\n`)
  process.exit(1)
}

const [major, minor] = process.versions.node.split('.').map(Number)
const newEnough = (major === 20 && minor >= 19) || (major === 22 && minor >= 12) || major > 22
if (!newEnough) {
  stop(
    `Your Node is too old (${process.versions.node}).`,
    'Get the newest one from https://nodejs.org/en/download, then double-click the start file again.',
  )
}

// npm writes this file last, so it is only there when everything arrived
const done = 'node_modules/.package-lock.json'
if (!existsSync(done) || statSync(done).mtimeMs < statSync('package-lock.json').mtimeMs) {
  console.log('\n Getting the parts ready. This only happens the first time and can take a minute or two.\n')
  const r = spawnSync('npm ci --no-fund --no-audit --loglevel=error', { stdio: 'inherit', shell: true })
  if (r.status !== 0) {
    stop("I couldn't get all the parts.", 'Check that your internet works, then double-click the start file again.')
  }
}

try {
  const { createServer } = await import('vite')
  const server = await createServer({ root, logLevel: 'error', server: { open: true } })
  await server.listen()
  console.log(`
 Rig Builder is open in your browser.
 No page? Type this in the address bar: ${server.resolvedUrls.local[0]}

 Keep this window open while you use it. Close it when you're done.
`)
} catch (e) {
  console.error(e)
  stop('Rig Builder could not start.', 'Restart your computer and try once more. The lines above say what went wrong.')
}
