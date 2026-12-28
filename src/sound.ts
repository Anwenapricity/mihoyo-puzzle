const cues = ['tap','select','start','tile','correct','wrong','turn','finish','perfect'] as const
type Cue = typeof cues[number]
const key = 'shiying:muted'
let muted = false
try { muted = localStorage.getItem(key) === '1' } catch { /* Private browsing */ }
export const isMuted = () => muted

let context: AudioContext | undefined
let generation = 0
const active = new Set<AudioBufferSourceNode>()
const samples = new Map<Cue, Promise<AudioBuffer>>()

export function setMuted(value: boolean) {
  muted = value
  generation++
  for (const source of active) source.stop()
  active.clear()
  try { localStorage.setItem(key, value ? '1' : '0') } catch { /* Session only */ }
  if (!value) play('tap')
}

function load(ctx: BaseAudioContext, cue: Cue) {
  const cached = samples.get(cue)
  if (cached) return cached
  const sample = fetch('./sfx/'+cue+'.wav')
    .then(response => response.arrayBuffer())
    .then(bytes => ctx.decodeAudioData(bytes))
  samples.set(cue,sample)
  sample.catch(() => samples.delete(cue))
  return sample
}

// Preload on the playback context, even if autoplay policy suspends it.
export function preloadSounds() {
  try {
    context ??= new AudioContext({latencyHint:'interactive'})
    for (const cue of cues) load(context,cue)
  } catch { /* Retry on the first gesture if context creation was blocked. */ }
}

function prepareOutput() {
  if (muted || !window.AudioContext) return
  try {
    const ctx = context ??= new AudioContext({latencyHint:'interactive'})
    if (ctx.state !== 'running') void ctx.resume().catch(()=>{})
  } catch { /* A click can retry after a blocked pointer event. */ }
}
window.addEventListener('pointerdown',prepareOutput,{capture:true,passive:true})
window.addEventListener('keydown',prepareOutput,true)

// Only unlock playback in response to a user gesture.
export async function play(cue: Cue) {
  if (muted || !window.AudioContext) return
  const current = generation
  try {
    const ctx = context ??= new AudioContext()
    const ready = ctx.state === 'running' ? undefined : ctx.resume()
    const sample = load(ctx,cue)
    const [buffer] = await Promise.all([sample,ready])
    if (current !== generation) return
    if (active.size >= 4) {
      const oldest = active.values().next().value!
      oldest.stop()
      active.delete(oldest)
    }
    const source = ctx.createBufferSource()
    source.buffer = buffer
    if (cue === 'tile') source.playbackRate.value = .95 + Math.random()*.1
    source.connect(ctx.destination)
    source.onended = () => active.delete(source)
    source.start()
    active.add(source)
  } catch { /* Audio may be unavailable. Gameplay stays independent. */ }
}
