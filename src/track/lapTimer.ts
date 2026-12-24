import type { Track } from './track'

/** A line across the track: its middle, which way the track runs through it, and half its length. */
interface Gate {
  x: number
  z: number
  tx: number
  tz: number
  half: number
}

/** What just happened, if anything: the lap started, a split was taken, or a lap was finished. */
export type LapEvent =
  | { kind: 'start' }
  | { kind: 'split'; split: number; of: number; time: number }
  | { kind: 'lap'; time: number; best: boolean }

/** How far past the track's edge a line still counts as crossed, metres: riding the very edge is fine. */
const MARGIN = 3

/**
 * Times laps over the splits. Crossing the start line starts the clock, and
 * the way you cross it sets which way round you're riding. The splits only
 * count in that order, and crossing the start line again the same way once
 * they're all taken finishes the lap and starts the next. Crossing it early
 * or the other way (turned back, cut across) starts over. Times are taken
 * at the line itself, not at the end of the frame that crossed it.
 */
export class LapTimer {
  private gates: Gate[] = []
  private last: { x: number; z: number } | undefined
  /** Seconds into this lap. */
  time = 0
  running = false
  /** The fastest lap so far on this track, seconds. */
  best = Infinity
  /** +1 riding along the track, -1 against it. */
  private way = 1
  /** Splits taken this lap. */
  private taken = 0
  /** The gate that counts next. */
  private next = 0

  /** Times laps over `splits` (samples of `track`, the start line first), forgetting the old track's best. */
  setGates(track: Track, splits: readonly number[]): void {
    const half = track.shape.width / 2 + MARGIN
    this.gates = splits.map((at) => {
      const { x, z, tx, tz } = track.samples[at]
      return { x, z, tx, tz, half }
    })
    this.best = Infinity
    this.reset()
  }

  /** Stops the clock, ready to start again at the start line (after a reset, say). */
  reset(): void {
    this.running = false
    this.time = 0
    this.taken = 0
    this.last = undefined
  }

  /** Moves the clock on `dt` seconds, with the bike now at (x, z). */
  update(x: number, z: number, dt: number): LapEvent | undefined {
    if (this.running) this.time += dt
    const last = this.last
    this.last = { x, z }
    if (!last) return
    const count = this.gates.length
    for (let gate = 0; gate < count; gate++) {
      const cross = crossed(this.gates[gate], last.x, last.z, x, z)
      if (!cross) continue
      // how long ago, within this frame, it was at the line
      const since = (1 - cross.t) * dt
      const time = this.time - since
      if (gate === 0) {
        const finished = this.running && this.taken === count - 1 && cross.way === this.way
        this.startLap(cross.way, since)
        if (!finished) return { kind: 'start' }
        const best = time < this.best
        if (best) this.best = time
        return { kind: 'lap', time, best }
      }
      if (!this.running || gate !== this.next) return
      this.taken++
      this.next = (gate + this.way + count) % count
      return { kind: 'split', split: this.taken, of: count - 1, time }
    }
  }

  /** Starts the clock, riding `way` round, `since` seconds after crossing the line. */
  private startLap(way: number, since: number): void {
    this.running = true
    this.time = since
    this.taken = 0
    this.way = way
    this.next = way > 0 ? 1 : this.gates.length - 1
  }
}

/**
 * Whether going from (ax, az) to (bx, bz) crosses `gate`'s line: which way
 * (+1 along the track, -1 against it) and how far along the step, 0 to 1.
 */
function crossed(gate: Gate, ax: number, az: number, bx: number, bz: number): { way: number; t: number } | null {
  const before = (ax - gate.x) * gate.tx + (az - gate.z) * gate.tz
  const after = (bx - gate.x) * gate.tx + (bz - gate.z) * gate.tz
  if (before < 0 === after < 0) return null
  // where it crosses, how far off the track's middle
  const t = before / (before - after)
  const x = ax + (bx - ax) * t
  const z = az + (bz - az) * t
  if (Math.abs(-(x - gate.x) * gate.tz + (z - gate.z) * gate.tx) > gate.half) return null
  return { way: after > before ? 1 : -1, t }
}
