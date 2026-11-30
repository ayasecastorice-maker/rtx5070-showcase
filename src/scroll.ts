import { useEffect } from 'react'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useShowcase } from './state'

gsap.registerPlugin(ScrollTrigger)
const sectionIds = [
  'overview',
  'explode',
  'architecture',
  'thermal',
  'dlss',
  'reflex',
  'creators',
  'specs',
  'studio',
]
let scroller: Lenis | null = null
export const navHeight = () => document.querySelector<HTMLElement>('.product-nav')?.offsetHeight || 52

export function jumpTo(id: string, fraction = 0, immediate = false) {
  const node = document.getElementById(id)
  if (!node) return
  const top = node.getBoundingClientRect().top + window.scrollY
  const travel = Math.max(0, node.offsetHeight - window.innerHeight + navHeight())
  const y = id === 'overview' && !fraction ? 0 : top - navHeight() + fraction * travel
  if (scroller) scroller.scrollTo(y, { immediate, duration: 0.95, force: true })
  else window.scrollTo({ top: y, behavior: 'instant' })
}

export function useScrollTimeline() {
  const reduced = useShowcase((s) => s.reducedMotion)
  useEffect(() => {
    const root = document.documentElement
    const triggers: ScrollTrigger[] = []
    const navLine = document.querySelector<HTMLElement>('.progress-fill')
    const lenis = reduced
      ? null
      : new Lenis({
          lerp: 0.085,
          prevent: (element) => !!element.closest('dialog, [data-lenis-prevent]'),
        })
    scroller = lenis
    const raf = (t: number) => lenis?.raf(t * 1000)
    lenis?.on('scroll', ScrollTrigger.update)
    if (lenis) gsap.ticker.add(raf)
    const sections = sectionIds.map((id) => document.getElementById(id)).filter((n): n is HTMLElement => !!n)
    let positions: { id: string; top: number }[] = []
    let offset = 0
    const measureSections = () => {
      offset = navHeight() + Math.min(window.innerHeight * 0.27, 210)
      positions = sections.map((section) => ({
        id: section.id,
        top: section.getBoundingClientRect().top + window.scrollY,
      }))
    }
    measureSections()
    const updateSection = () => {
      const marker = window.scrollY + offset
      let id = 'overview'
      for (const section of positions) {
        if (section.top <= marker) id = section.id
        else break
      }
      if (useShowcase.getState().section !== id) useShowcase.setState({ section: id })
    }
    const syncPage = (self: ScrollTrigger) => {
      if (navLine) navLine.style.transform = 'scaleX(' + self.progress + ')'
      useShowcase.setState({ pageProgress: self.progress })
      updateSection()
    }
    triggers.push(
      ScrollTrigger.create({
        start: 0,
        end: 'max',
        onUpdate: syncPage,
        onRefresh: (self) => {
          measureSections()
          syncPage(self)
        },
      }),
    )
    for (const id of ['overview', 'explode'] as const) {
      const node = document.getElementById(id)
      if (!node) continue
      const intro = node.querySelectorAll<HTMLElement>('.scroll-copy span')
      const controls = node.querySelector<HTMLElement>('.hero-copy')
      const quote = node.querySelector<HTMLElement>('.scroll-copy')
      const update = (self: ScrollTrigger) => {
        const p = self.progress
        if (id === 'overview') {
          useShowcase.setState({ heroProgress: p })
          if (controls) {
            const hidden = !reduced && p > 0.29
            if (controls.inert !== hidden) controls.inert = hidden
            controls.style.opacity = String(reduced ? 1 : Math.max(0, 1 - p * 3.4))
            controls.style.transform = `translate3d(0,${reduced ? 0 : -44 * Math.min(p * 3, 1)}px,0)`
          }
          if (quote)
            quote.style.opacity = String(reduced ? 0 : Math.max(0, Math.min(1, (p - 0.32) * 8, (1 - p) * 8)))
          intro.forEach((word, i) => {
            word.style.color = p > 0.36 + i * 0.05 ? '#f5f5f7' : '#555955'
          })
        } else {
          useShowcase.setState({ explodeProgress: p })
        }
      }
      triggers.push(
        ScrollTrigger.create({
          trigger: node,
          start: () => 'top top+=' + navHeight(),
          end: () => '+=' + Math.max(1, node.offsetHeight - window.innerHeight + navHeight()),
          onRefresh: update,
          onUpdate: update,
        }),
      )
    }
    const onHash = () => {
      const id = location.hash.slice(1)
      if (id) jumpTo(id, 0, true)
    }
    const handleAnchor = (event: MouseEvent) => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const link = (event.target as Element)?.closest<HTMLAnchorElement>('a[href^="#"]')
      const id = link?.hash.slice(1)
      if (!id || !document.getElementById(id)) return
      event.preventDefault()
      if (location.hash !== '#' + id) history.pushState(null, '', '#' + id)
      jumpTo(id)
      if (id === 'main') document.getElementById(id)?.focus({ preventScroll: true })
    }
    document.addEventListener('click', handleAnchor)
    window.addEventListener('hashchange', onHash)
    const refresh = requestAnimationFrame(() => {
      ScrollTrigger.refresh()
      onHash()
    })
    let resizeFrame = 0
    let lastHeight = document.body.scrollHeight
    const layout = new ResizeObserver(() => {
      const h = document.body.scrollHeight
      if (h === lastHeight) return
      lastHeight = h
      cancelAnimationFrame(resizeFrame)
      resizeFrame = requestAnimationFrame(() => {
        lenis?.resize()
        ScrollTrigger.refresh()
      })
    })
    layout.observe(document.body)
    root.classList.toggle('reduce-motion', reduced)
    return () => {
      cancelAnimationFrame(refresh)
      cancelAnimationFrame(resizeFrame)
      layout.disconnect()
      document.removeEventListener('click', handleAnchor)
      window.removeEventListener('hashchange', onHash)
      triggers.forEach((t) => t.kill())
      gsap.ticker.remove(raf)
      lenis?.destroy()
      scroller = null
    }
  }, [reduced])
}
