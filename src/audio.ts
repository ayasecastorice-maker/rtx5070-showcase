import { useShowcase } from './state'

let context: AudioContext | undefined
let volume: GainNode | undefined
let filter: BiquadFilterNode | undefined
let pan: StereoPannerNode | undefined

function updateFan() {
  if (!context || !volume || !filter || !pan) return
  const { sound, load, section } = useShowcase.getState()
  const active = sound && section === 'thermal' && !document.hidden
  volume.gain.setTargetAtTime(active ? 0.018 + load * 0.00065 : 0, context.currentTime, 0.14)
  filter.frequency.setTargetAtTime(210 + load * 9, context.currentTime, 0.2)
  pan.pan.setTargetAtTime((load - 60) / 200, context.currentTime, 0.25)
}

export function audioTick() {
  if (!context || !useShowcase.getState().sound || document.hidden) return
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  const now = context.currentTime
  oscillator.type = 'sine'
  oscillator.frequency.setValueAtTime(1080, now)
  oscillator.frequency.exponentialRampToValueAtTime(480, now + 0.034)
  gain.gain.setValueAtTime(0.025, now)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035)
  oscillator.connect(gain).connect(context.destination)
  oscillator.start(now)
  oscillator.stop(now + 0.036)
  oscillator.onended = () => {
    oscillator.disconnect()
    gain.disconnect()
  }
}

export async function toggleSound() {
  if (!context) {
    context = new AudioContext()
    volume = context.createGain()
    filter = context.createBiquadFilter()
    pan = context.createStereoPanner()
    filter.type = 'lowpass'
    const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate)
    const data = buffer.getChannelData(0)
    let sample = 0
    for (let i = 0; i < data.length; i++) {
      sample = (sample + (Math.random() * 2 - 1) * 0.075) / 1.028
      data[i] = sample * 2
    }
    const noise = context.createBufferSource()
    noise.buffer = buffer
    noise.loop = true
    volume.gain.value = 0
    noise.connect(filter).connect(pan).connect(volume).connect(context.destination)
    noise.start()
    useShowcase.subscribe((next, prev) => {
      if (next.load !== prev.load || next.section !== prev.section || next.sound !== prev.sound) updateFan()
    })
    document.addEventListener('visibilitychange', updateFan)
  }
  const enable = !useShowcase.getState().sound
  if (enable) await context.resume()
  useShowcase.setState({ sound: enable })
  if (enable) audioTick()
  else await context.suspend()
}
