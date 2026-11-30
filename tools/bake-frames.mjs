// node tools/bake-frames.mjs                 regenerate both bundled sequences
// node tools/bake-frames.mjs --preview DIR   render inspection PNGs into DIR
// Requires a local Chrome and Playwright, as in bench-lite.cjs.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { createServer } from 'vite'

const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const root = fileURLToPath(new URL('../', import.meta.url))
const args = process.argv.slice(2)
const preview = args[0] === '--preview' && args.length === 2
assert(preview || !args.length, 'Expected --preview OUTPUT_DIRECTORY or no arguments')
const work = await fs.mkdtemp(path.join(os.tmpdir(), 'rtx5070-bake-'))
const pagePath = '/__offline-bake.html'
const fixture = '<!doctype html><meta charset="utf-8"><style>html,body,#stage{width:900px;height:560px;position:relative;margin:0;overflow:hidden}</style><div id="stage"></div><script type="module" src="/tools/bake-stage.tsx"></script>'
let server, browser
try {
  server = await createServer({
    root,
    cacheDir: path.join(root, 'node_modules/.cache/sequence-bake-vite'),
    logLevel: 'warn',
    server: { host: '127.0.0.1', port: 0, hmr: false, open: false },
    plugins: [{
      name: 'offline-bake-entry',
      configureServer(vite) {
        vite.middlewares.use(async (req, res, next) => {
          if (req.url?.split('?')[0] !== pagePath) return next()
          try {
            const html = await vite.transformIndexHtml(pagePath, fixture)
            res.setHeader('Content-Type', 'text/html; charset=utf-8')
            res.end(html)
          } catch (error) { next(error) }
        })
      },
    }],
  })
  await server.listen()
  const { port } = server.httpServer.address()
  browser = await chromium.launch({ channel: 'chrome', args: ['--no-proxy-server'] })
  const page = await browser.newPage({ viewport: { width: 900, height: 560 }, deviceScaleFactor: 2 })
  const errors = []
  page.on('pageerror', error => { errors.push(error.message); console.error(error.message) })
  async function open(mode) {
    await page.goto('http://127.0.0.1:' + port + pagePath + '?mode=' + mode)
    await page.waitForFunction(() => typeof window.captureSequence === 'function', null, {timeout: 60000})
    assert.deepEqual(errors, [])
  }
  async function capture(progress, view, file) {
    const { data, anchor } = await page.evaluate(([progress, view]) =>
      window.captureSequence(progress, view), [progress, view])
    const format = view === 'sequence' ? 'webp' : 'png'
    assert(data.startsWith('data:image/' + format + ';base64,'))
    const pixels = Buffer.from(data.slice(data.indexOf(',') + 1), 'base64')
    assert(pixels.length > 4000, 'Unexpected empty frame at ' + file)
    await fs.writeFile(file, pixels)
    return { anchor, hash: createHash('sha256').update(pixels).digest('hex') }
  }
  async function saveSheet(directory) {
    const uri = await page.evaluate(() => window.captureReferenceSheet())
    await fs.mkdir(directory, { recursive: true })
    await fs.writeFile(path.join(directory, 'rtx5070-fe-views.png'), Buffer.from(uri.split(',')[1], 'base64'))
  }
  if (preview) {
    const output = path.resolve(args[1])
    await fs.mkdir(output, { recursive: true })
    await open('hero')
    for (const view of ['front', 'rear', 'power', 'pcie', 'io', 'tail', 'oblique', 'intake', 'detail', 'bladeDetail', 'railDetail']) {
      await capture(0, view, path.join(output, view + '.png'))
    }
    await saveSheet(output)
    await capture(0, 'studio', path.join(output, 'hero.png'))
    await open('explode')
    await capture(.5, 'studio', path.join(output, 'explode.png'))
    console.log('Inspection PNGs saved in', output)
  } else {
    const anchors = []
    const modes = [['hero', 30], ['explode', 45]]
    for (const [mode, count] of modes) {
      await open(mode)
      const dir = path.join(work, mode)
      await fs.mkdir(dir)
      const hashes = new Set()
      for (let i = 0; i < count; i++) {
        const name = String(i).padStart(2, '0') + '.webp'
        const { hash, anchor } = await capture(i / (count - 1), 'sequence', path.join(dir, name))
        hashes.add(hash)
        if (mode === 'explode') {
          assert(anchor?.x > 0 && anchor.x < 1 && anchor.y > 0 && anchor.y < 1 && anchor.label,
            'Missing or offscreen leader at ' + name)
          anchors.push(anchor)
        }
      }
      assert(hashes.size >= count - 1, 'Expected moving poses in the ' + mode + ' sequence')
      console.log(mode, count + ' frames rendered')
    }
    assert.equal(new Set(anchors.map(a => a.label)).size, 5)
    assert.deepEqual(errors, [])
    await open('hero')
    await saveSheet(path.join(work, 'reference'))
    // Finish both complete sequences and their projections before updating the public library.
    for (const [mode] of modes) {
      await fs.cp(path.join(work, mode), path.join(root, 'public/frames', mode), { recursive: true })
    }
    await fs.cp(path.join(work, 'reference'), path.join(root, 'public/reference'), { recursive: true })
    await fs.writeFile(path.join(root, 'src/scene/bakedAnchors.json'), JSON.stringify(anchors, null, 2) + '\n')
  }
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server?.close()
  assert.equal(path.dirname(path.resolve(work)), path.resolve(os.tmpdir()))
  assert(path.basename(work).startsWith('rtx5070-bake-'))
  await fs.rm(work, { recursive: true, force: true })
}
