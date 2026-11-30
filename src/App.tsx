import { useEffect } from 'react'
import Navigation from './navigation'
import Opening from './chapters/Opening'
import Labs from './chapters/Labs'
import Collection from './chapters/Collection'
import { useScrollTimeline } from './scroll'
import { audioTick } from './audio'

export default function App() {
  useScrollTimeline()
  useEffect(() => {
    const tick = (e: MouseEvent) => {
      if ((e.target as Element)?.closest('button, select, a')) audioTick()
    }
    document.addEventListener('click', tick)
    return () => document.removeEventListener('click', tick)
  }, [])
  return (
    <>
      <Navigation />
      <main id="main" tabIndex={-1}>
        <Opening />
        <Labs />
        <Collection />
      </main>
    </>
  )
}
