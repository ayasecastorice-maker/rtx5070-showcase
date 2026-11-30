// Usage: node tools/bench-lite.cjs <dist-directory> [runs=3] [output.json] [comparison-dist] [first-build-anchors.json]
// Passing two builds alternates which one runs first in each matched pair of fresh contexts.
// Install Playwright locally, or point PLAYWRIGHT_MODULE at an existing installation.
const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const zlib = require('node:zlib')
const crypto = require('node:crypto')
const assert = require('node:assert/strict')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')

const directories = [path.resolve(process.argv[2] || 'dist')]
if (process.argv[5]) directories.push(path.resolve(process.argv[5]))
const runs = Number(process.argv[3] || 3)
const output = process.argv[4]
const viewport = { width: 1360, height: 890 }
const duration = 1500
const distance = 983
const flags = [
  '--no-proxy-server',
  '--use-gl=angle',
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
]
const currentAnchors = path.join(__dirname, '../src/scene/bakedAnchors.json')

function buildFingerprint(dir) {
  const files = fs
    .readdirSync(dir, { recursive: true })
    .filter((name) => fs.statSync(path.join(dir, name)).isFile())
  const sha = crypto.createHash('sha256')
  let bytes = 0
  for (const name of files.map((name) => name.replaceAll('\\', '/')).sort()) {
    const data = fs.readFileSync(path.join(dir, name))
    bytes += data.length
    sha.update(name + '\0' + crypto.createHash('sha256').update(data).digest('hex') + '\n')
  }
  return { files: files.length, bytes, sha256: sha.digest('hex') }
}

async function serve(dir) {
  const cache = new Map()
  const types = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
    '.png': 'image/png',
    '.avif': 'image/avif',
    '.webm': 'video/webm',
    '.mp4': 'video/mp4',
  }
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost')
    const file = path.resolve(
      dir,
      '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)),
    )
    if (path.relative(dir, file).startsWith('..') || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404).end()
      return
    }
    const ext = path.extname(file)
    const compress = ['.html', '.js', '.css', '.json', '.svg'].includes(ext)
    if (!cache.has(file)) {
      const bytes = fs.readFileSync(file)
      cache.set(file, compress ? zlib.gzipSync(bytes) : bytes)
    }
    const content = cache.get(file)
    const headers = {
      'Content-Type': types[ext] || 'application/octet-stream',
      'Cache-Control': 'public, max-age=3600',
    }
    if (compress) headers['Content-Encoding'] = 'gzip'
    const range = !compress && /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '')
    if (range) {
      const start = Number(range[1]),
        end = Math.min(content.length - 1, range[2] ? Number(range[2]) : content.length - 1)
      if (start > end) {
        res.writeHead(416).end()
        return
      }
      res
        .writeHead(206, {
          ...headers,
          'Content-Range': `bytes ${start}-${end}/${content.length}`,
          'Content-Length': end - start + 1,
        })
        .end(content.subarray(start, end + 1))
    } else {
      res.writeHead(200, { ...headers, 'Content-Length': content.length }).end(content)
    }
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return { server, url: 'http://127.0.0.1:' + server.address().port }
}

function stats(intervals) {
  const total = intervals.reduce((sum, x) => sum + x, 0)
  const ordered = [...intervals].sort((a, b) => a - b)
  const round = (n) => Math.round(n * 100) / 100
  const over25ms = intervals.filter((x) => x > 25).length
  return {
    intervals: intervals.length,
    elapsedMs: round(total),
    fps: round((1000 * intervals.length) / total),
    p50Ms: round(ordered[Math.ceil(ordered.length * 0.5) - 1]),
    p95Ms: round(ordered[Math.ceil(ordered.length * 0.95) - 1]),
    over25ms,
    over25Pct: round((100 * over25ms) / intervals.length),
  }
}

async function scrollSample(page, startY) {
  const measured = await page.evaluate(
    ({ startY, duration, distance }) =>
      new Promise((resolve) => {
        const stamps = []
        function frame(now) {
          stamps.push(now)
          const fraction = Math.min(1, (now - stamps[0]) / duration)
          window.scrollTo(0, startY + fraction * distance)
          if (fraction < 1) requestAnimationFrame(frame)
          else
            resolve({ intervals: stamps.slice(1).map((stamp, i) => stamp - stamps[i]), endY: window.scrollY })
        }
        requestAnimationFrame(frame)
      }),
    { startY, duration, distance },
  )
  assert.ok(Math.abs(measured.endY - startY - distance) <= 1, 'Wrong scroll distance')
  return {
    ...stats(measured.intervals),
    startY,
    endY: measured.endY,
    frameIntervalsMs: measured.intervals.map((x) => Number(x.toFixed(3))),
  }
}

async function position(page, y, settle) {
  await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), y)
  await page.waitForTimeout(settle)
  assert.ok(Math.abs((await page.evaluate(() => scrollY)) - y) <= 1, 'Scroll position did not settle')
}

async function explodeRange(page) {
  return page.evaluate(() => {
    const node = document.getElementById('explode')
    const nav = document.querySelector('.product-nav').offsetHeight
    return {
      start: node.getBoundingClientRect().top + scrollY - nav,
      travel: node.offsetHeight - innerHeight + nav,
    }
  })
}

async function checkPhases(page, range, anchors) {
  const results = []
  const samples = [4, 13, 22, 32, 40]
  for (const [phase, index] of samples.entries()) {
    await position(page, Math.round(range.start + (range.travel * index) / (anchors.length - 1)), 400)
    await page.waitForFunction((label) => {
      const svg = document.querySelector('.device-stage--explode svg')
      return svg?.querySelector('text')?.textContent === label
    }, anchors[index].label)
    const stage = page.locator('.device-stage--explode')
    const result = await stage.evaluate(
      (el, { anchor, phase }) => {
        const pin = el.querySelector('svg circle')
        const svg = pin.ownerSVGElement
        const b = el.getBoundingClientRect()
        const scale = Math.min(b.width / 900, b.height / 560)
        const x = b.width / 2 + (anchor.x - 0.5) * 900 * scale
        const y = b.height / 2 + (anchor.y - 0.5) * 560 * scale
        const pt = new DOMPoint(pin.cx.baseVal.value, pin.cy.baseVal.value).matrixTransform(
          pin.getScreenCTM(),
        )
        const error = Math.hypot(pt.x - b.left - x, pt.y - b.top - y)
        const button = document.querySelectorAll('.layer-controls button')[phase]
        return {
          label: svg.querySelector('text').textContent,
          anchorErrorPx: Number(error.toFixed(3)),
          active: button?.getAttribute('aria-pressed') === 'true',
          path: !!svg.querySelector('path')?.getAttribute('d'),
          visible: getComputedStyle(pin).visibility !== 'hidden',
        }
      },
      { anchor: anchors[index], phase },
    )
    assert.ok(
      result.active && result.path && result.visible && result.anchorErrorPx < 1,
      JSON.stringify(result),
    )
    // Sample the actual raster source after timing. The SVG and background cannot affect these values.
    const picture = stage.locator('canvas:visible, img:visible, video:visible').first()
    assert.equal(await picture.count(), 1, 'No displayed product frame')
    const raster = await picture.evaluate((source) => {
      const probe = document.createElement('canvas')
      probe.width = 96
      probe.height = 64
      const ctx = probe.getContext('2d', { willReadFrequently: true })
      const imageBox = source.getBoundingClientRect()
      const clip = source.parentElement
      const clipBox = clip.getBoundingClientRect()
      const isClippedImage =
        source instanceof HTMLImageElement &&
        getComputedStyle(clip).overflow === 'hidden' &&
        (imageBox.width > clipBox.width + 1 || imageBox.height > clipBox.height + 1)
      if (isClippedImage) {
        const scaleX = source.naturalWidth / imageBox.width
        const scaleY = source.naturalHeight / imageBox.height
        ctx.drawImage(
          source,
          (clipBox.left - imageBox.left) * scaleX,
          (clipBox.top - imageBox.top) * scaleY,
          clipBox.width * scaleX,
          clipBox.height * scaleY,
          0,
          0,
          probe.width,
          probe.height,
        )
      } else {
        ctx.drawImage(source, 0, 0, probe.width, probe.height)
      }
      const pixels = ctx.getImageData(0, 0, probe.width, probe.height).data
      let visiblePixels = 0
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i + 3] > 12 && Math.max(pixels[i], pixels[i + 1], pixels[i + 2]) > 24) visiblePixels++
      }
      return { visiblePixels, png: probe.toDataURL('image/png').split(',')[1] }
    })
    assert(raster.visiblePixels > 100, 'Product frame is blank')
    result.visiblePixels = raster.visiblePixels
    result.imageSHA256 = crypto.createHash('sha256').update(Buffer.from(raster.png, 'base64')).digest('hex')
    results.push(result)
  }
  assert.equal(new Set(results.map((r) => r.imageSHA256)).size, samples.length, 'Repeated product frame')
  return results
}

async function checkMovingLeaders(page, range) {
  const start = Math.round(range.start)
  await position(page, start, 550)
  await page.waitForFunction(() =>
    document.querySelector('.device-stage--explode svg circle')?.hasAttribute('cx'),
  )
  // A separate, untimed 0–100% sweep checks that the overlay updates during motion as well as at stops.
  const proof = await page.evaluate(
    ({ start, travel }) =>
      new Promise((resolve) => {
        const stage = document.querySelector('.device-stage--explode')
        const pin = stage.querySelector('svg circle')
        const legend = stage.querySelector('svg text')
        const positions = new Set()
        const labels = new Set()
        let first
        function frame(time) {
          first ??= time
          const p = Math.min(1, (time - first) / 2200)
          window.scrollTo(0, start + p * travel)
          if (getComputedStyle(pin).visibility === 'visible' && legend.textContent) {
            const dot = new DOMPoint(pin.cx.baseVal.value, pin.cy.baseVal.value).matrixTransform(
              pin.getScreenCTM(),
            )
            const stageBox = stage.getBoundingClientRect()
            positions.add((dot.x - stageBox.left).toFixed(1) + ',' + (dot.y - stageBox.top).toFixed(1))
            labels.add(legend.textContent)
          }
          if (p < 1) requestAnimationFrame(frame)
          else resolve({ positions: positions.size, labels: [...labels] })
        }
        requestAnimationFrame(frame)
      }),
    { start, travel: range.travel },
  )
  assert(proof.positions >= 15, 'Moving SVG did not track the sequence')
  assert.equal(proof.labels.length, 5, 'A moving phase label was missing')
  return proof
}

async function trial(browser, url, verify, anchors) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    locale: 'zh-CN',
    reducedMotion: 'no-preference',
  })
  try {
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url() + ' ' + r.status())
    })
    await page.goto(url, { waitUntil: 'networkidle' })
    await page.waitForFunction(() => document.querySelector('.quality-trigger')?.textContent.includes('Lite'))
    await page.waitForTimeout(1100)
    const renderer = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2')
      const info = gl?.getExtension('WEBGL_debug_renderer_info')
      const name = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : ''
      gl?.getExtension('WEBGL_lose_context')?.loseContext()
      return name
    })
    assert.match(renderer, /swiftshader/i)
    const range = await explodeRange(page)
    const routes = { hero: 0, explode: Math.round(range.start + range.travel * 0.38) }
    const samples = {}
    for (const [chapter, start] of Object.entries(routes)) {
      for (const visit of ['first', 'repeat']) {
        await position(page, start, 550)
        samples[chapter + '.' + visit] = await scrollSample(page, start)
      }
    }
    const phases = verify ? await checkPhases(page, range, anchors) : undefined
    const movingLeaders = verify ? await checkMovingLeaders(page, range) : undefined
    assert.deepEqual(errors, [])
    return { renderer, routes, samples, phases, movingLeaders }
  } finally {
    await context.close()
  }
}

async function main() {
  assert(Number.isInteger(runs) && runs > 0)
  const builds = []
  let browser
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true, args: flags })
    for (const [index, dir] of directories.entries()) {
      const report = {
        browser: browser.version(),
        viewport,
        dpr: 1,
        duration,
        distance,
        flags,
        build: path.basename(dir),
        allFiles: buildFingerprint(dir),
        indexSHA256: crypto
          .createHash('sha256')
          .update(fs.readFileSync(path.join(dir, 'index.html')))
          .digest('hex'),
        trials: [],
      }
      const anchorFile = index === 0 && process.argv[6] ? process.argv[6] : currentAnchors
      const anchors = JSON.parse(fs.readFileSync(anchorFile, 'utf8'))
      builds.push({ ...(await serve(dir)), report, anchors })
    }
    for (let i = 0; i < runs; i++) {
      const order = i % 2 === 0 ? builds : [...builds].reverse()
      for (const { url, report, anchors } of order) {
        const result = await trial(browser, url, i === runs - 1, anchors)
        report.trials.push(result)
        const summary = Object.fromEntries(
          Object.entries(result.samples).map(([k, v]) => [k, [v.fps, v.p95Ms]]),
        )
        console.log(report.build, 'trial', i + 1, JSON.stringify(summary))
      }
    }
    for (const { report } of builds) {
      report.pooled = {}
      for (const key of Object.keys(report.trials[0].samples)) {
        report.pooled[key] = stats(report.trials.flatMap((t) => t.samples[key].frameIntervalsMs))
      }
      console.log(report.build, 'pooled', JSON.stringify(report.pooled))
      console.log(report.build, 'moving leaders', JSON.stringify(report.trials.at(-1).movingLeaders))
    }
    const protocol = {
      dateUTC: new Date().toISOString(),
      profile:
        'Headless Chrome, automatic Lite, ANGLE SwiftShader, normal motion, loopback HTTP with gzip for HTML/JS/CSS/JSON/SVG.',
      sampling:
        'One fresh browser context per build per pair. First forward traversal then immediate-position reset, 550 ms settle, and repeat. Linear window.scrollTo driven by a single page-side requestAnimationFrame loop. No screenshot, image readback, or IPC during timing.',
      routes:
        'Hero from scrollY=0 and explode starting at 38% of its sticky travel. Both move 983 CSS pixels in 1500 ms.',
      metrics:
        'Pooled FPS is 1000 * interval count / elapsed milliseconds. P50/P95 use nearest rank. Slow intervals exceed 25 ms.',
      validation:
        'After timing, five representative product frames and letterboxed leader anchors are checked, followed by an independently observed 2200 ms sweep across the five layers.',
    }
    const result =
      builds.length === 1
        ? { protocol, ...builds[0].report }
        : {
            protocol,
            order: Array.from({ length: runs }, (_, i) =>
              i % 2 === 0 ? ['before', 'after'] : ['after', 'before'],
            ),
            before: builds[0].report,
            after: builds[1].report,
          }
    if (output) fs.writeFileSync(output, JSON.stringify(result, null, 2) + '\n')
  } finally {
    await browser?.close()
    for (const { server } of builds) server.close()
  }
}
main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
