import {
  RGBA,
  Renderable,
  type OptimizedBuffer,
  type RenderableOptions,
  type RenderContext,
} from "@opentui/core"
import { extend, useRenderer } from "@opentui/solid"
import { createEffect, createSignal, onCleanup, type Accessor } from "solid-js"

export type MatrixIntensity = "subtle" | "normal"

// Only the film's binary rain, and only single-cell glyphs, so a column never paints over its neighbour.
export const MATRIX_GLYPHS = ["0", "1"]

type MatrixRainOptions = RenderableOptions<MatrixRainRenderable> & {
  intensity?: MatrixIntensity
  active?: boolean
  backgroundColor?: RGBA
  headColor?: RGBA
}

const SPACE = 0x20

// Not live: a live node keeps the renderer running, so renderer.idle(), which mini and the CLI await,
// never resolves. The component subscribes to the renderer's shared animation clock instead, and
// `paint` only touches blank cells so it never obstructs text.
export class MatrixRainRenderable extends Renderable {
  private _intensity: MatrixIntensity = "subtle"
  private _activeFlag = false
  private _base = RGBA.fromInts(0, 0, 0, 255)
  private _head = RGBA.fromInts(255, 255, 255, 255)
  private _trail: RGBA[] = []
  private _paletteKey = ""

  private _gridW = 0
  private _gridH = 0
  private _headY = new Float64Array(0)
  private _speed = new Float64Array(0)
  private _trailLen = new Float64Array(0)
  private _seed = new Uint32Array(0)

  private _paintedX = new Int32Array(0)
  private _paintedY = new Int32Array(0)
  private _paintedChar = new Uint32Array(0)
  private _paintedCount = 0

  private _pendingX = new Int32Array(0)
  private _pendingY = new Int32Array(0)
  private _pendingGlyph = new Int32Array(0)
  private _pendingLevel = new Int32Array(0)
  private _pendingCount = 0

  private _rng = 0x9e3779b9
  private _lastTime = -1
  private _tick = 0
  private _needsClear = false

  constructor(ctx: RenderContext, options: MatrixRainOptions = {}) {
    super(ctx, options)
    this.configure(options)
  }

  configure(options: {
    intensity?: MatrixIntensity
    active?: boolean
    backgroundColor?: RGBA
    headColor?: RGBA
  }) {
    const wasActive = this._activeFlag
    if (options.intensity !== undefined) this._intensity = options.intensity
    if (options.active !== undefined) this._activeFlag = options.active
    if (options.backgroundColor) this._base = options.backgroundColor
    if (options.headColor) this._head = options.headColor
    const key = `${this._head.toString()}|${this._intensity}`
    if (key !== this._paletteKey) {
      this._paletteKey = key
      this.rebuildPalette()
    }
    // Turning off must remove what is already painted: the scene does not repaint blank cells on
    // its own, so the next frame clears them.
    if (wasActive && !this._activeFlag) {
      this._needsClear = true
      this._ctx.requestRender()
    }
    if (!this._activeFlag) this._lastTime = -1
  }

  // Trail fades from near-white to a dim-but-visible grey, never all the way into the background, so it
  // stays legible on every theme.
  private rebuildPalette() {
    const levels = this._intensity === "normal" ? 12 : 9
    const near = 0.85
    const far = 0.34
    this._trail = Array.from({ length: levels }, (_, index) => {
      const scale = near + (far - near) * (index / (levels - 1))
      return RGBA.fromInts(
        Math.round(this._head.r * scale),
        Math.round(this._head.g * scale),
        Math.round(this._head.b * scale),
        255,
      )
    })
  }

  private ensureGrid(width: number, height: number) {
    if (width === this._gridW && height === this._gridH) return
    this._gridW = width
    this._gridH = height
    this._headY = new Float64Array(width)
    this._speed = new Float64Array(width)
    this._trailLen = new Float64Array(width)
    this._seed = new Uint32Array(width)
    const cells = Math.max(1, width * height)
    this._paintedX = new Int32Array(cells)
    this._paintedY = new Int32Array(cells)
    this._paintedChar = new Uint32Array(cells)
    this._pendingX = new Int32Array(cells)
    this._pendingY = new Int32Array(cells)
    this._pendingGlyph = new Int32Array(cells)
    this._pendingLevel = new Int32Array(cells)
    this._paintedCount = 0
    for (let column = 0; column < width; column++) this.seedColumn(column, true)
  }

  private rand() {
    let value = (this._rng += 0x6d2b79f5)
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }

  // Columns always cycle: after a trail leaves the bottom it is respawned above the top. `spread`
  // multiplies the random head start, so a larger spread leaves more columns off-screen at once and
  // lowers the on-screen density without ever retiring a column (which would make the rain die out).
  private seedColumn(column: number, above: boolean, spread = 1) {
    const trail = (this._intensity === "normal" ? 9 : 6) + this.rand() * (this._intensity === "normal" ? 20 : 13)
    this._trailLen[column] = trail
    this._speed[column] = 7 + this.rand() * (this._intensity === "normal" ? 18 : 12)
    const height = this._gridH || 24
    this._headY[column] = above ? -trail - this.rand() * height * spread : this.rand() * height
    this._seed[column] = (this.rand() * 0xffffffff) >>> 0
  }

  // Driven by the renderer's shared animation clock while the component is active. `ticks` is the number
  // of clock intervals that elapsed, `time` is the clock's current time in milliseconds.
  advance(ticks: number, time: number) {
    if (!this._activeFlag) return
    // Seed columns against the real grid before advancing; paint() may not have run yet.
    this.ensureGrid(this._ctx.width, this._ctx.height)
    const delta = this._lastTime < 0 ? 0 : Math.min(0.25, Math.max(0, (time - this._lastTime) / 1000))
    this._lastTime = time
    this._tick += Math.max(1, ticks)
    for (let column = 0; column < this._gridW; column++) {
      this._headY[column] += this._speed[column] * delta
      if (this._headY[column] - this._trailLen[column] > this._gridH + 2)
        this.seedColumn(column, true, this._intensity === "normal" ? 2 : 6)
    }
  }

  paint = (buffer: OptimizedBuffer) => {
    if (this.isDestroyed) return
    if (!this._activeFlag) {
      if (this._needsClear) {
        this.clearPainted(buffer)
        this._needsClear = false
      }
      return
    }
    const width = buffer.width
    const height = buffer.height
    if (width <= 0 || height <= 0) return
    this.ensureGrid(width, height)
    this.clearPainted(buffer)

    const base = this._base
    const baseBytes = base.buffer
    buffer.withBuffers((cells) => {
      let count = 0
      for (let column = 0; column < width; column++) {
        const head = Math.floor(this._headY[column])
        const trail = Math.floor(this._trailLen[column])
        for (let k = 0; k < trail; k++) {
          const y = head - k
          if (y < 0 || y >= height) continue
          const index = y * width + column
          const char = cells.char[index]
          if (char !== SPACE && char !== 0) continue
          const bg = index * 4
          if (
            cells.bg[bg] !== baseBytes[0] ||
            cells.bg[bg + 1] !== baseBytes[1] ||
            cells.bg[bg + 2] !== baseBytes[2]
          )
            continue
          const hash = (Math.imul(column + 1, 0x9e3779b1) ^ Math.imul(y + 1, 0x85ebca6b) ^ this._seed[column]) >>> 0
          let glyph = hash % MATRIX_GLYPHS.length
          if (k === 0) glyph = (hash ^ Math.imul(this._tick, 0x27d4eb2f)) >>> 0
          else if ((hash ^ Math.imul(Math.floor(this._tick / 3), 0x165667b1)) % 8 === 0)
            glyph = (hash ^ Math.imul(this._tick, 0x27d4eb2f)) >>> 0
          this._pendingX[count] = column
          this._pendingY[count] = y
          this._pendingGlyph[count] = glyph % MATRIX_GLYPHS.length
          this._pendingLevel[count] = this.levelFor(k, trail)
          count++
        }
      }
      this._pendingCount = count
    })

    for (let n = 0; n < this._pendingCount; n++) {
      const x = this._pendingX[n]
      const y = this._pendingY[n]
      const glyph = MATRIX_GLYPHS[this._pendingGlyph[n]]
      const level = this._pendingLevel[n]
      const color = level === 0 ? this._head : this._trail[level - 1] ?? this._trail[this._trail.length - 1]
      buffer.setCell(x, y, glyph, color, base)
      this._paintedX[n] = x
      this._paintedY[n] = y
      this._paintedChar[n] = glyph.codePointAt(0) ?? 0
    }
    this._paintedCount = this._pendingCount
  }

  private clearPainted(buffer: OptimizedBuffer) {
    if (this._paintedCount === 0) return
    const width = buffer.width
    const height = buffer.height
    const base = this._base
    buffer.withBuffers((cells) => {
      for (let n = 0; n < this._paintedCount; n++) {
        const x = this._paintedX[n]
        const y = this._paintedY[n]
        if (x >= width || y >= height) continue
        if (cells.char[y * width + x] === this._paintedChar[n]) buffer.setCell(x, y, " ", base, base)
      }
    })
    this._paintedCount = 0
  }

  private levelFor(index: number, trail: number) {
    if (index === 0) return 0
    const levels = this._trail.length
    return 1 + Math.min(levels - 1, Math.floor((index / Math.max(1, trail)) * levels))
  }
}

declare module "@opentui/solid" {
  interface OpenTUIComponents {
    matrix_rain: typeof MatrixRainRenderable
  }
}

extend({ matrix_rain: MatrixRainRenderable })

export function MatrixRain(props: {
  active: Accessor<boolean>
  intensity: Accessor<MatrixIntensity>
  fps: Accessor<number>
  backgroundColor: Accessor<RGBA>
  headColor: Accessor<RGBA>
}) {
  const renderer = useRenderer()
  const [node, setNode] = createSignal<MatrixRainRenderable>()
  let stopTick: (() => void) | undefined

  const bind = (value: MatrixRainRenderable | null) => {
    const previous = node()
    if (previous) renderer.removePostProcessFn(previous.paint)
    setNode(value ?? undefined)
    if (value) renderer.addPostProcessFn(value.paint)
  }

  onCleanup(() => {
    stopTick?.()
    const current = node()
    if (current) renderer.removePostProcessFn(current.paint)
  })

  createEffect(() => {
    const current = node()
    if (!current) return
    const active = props.active()
    const fps = props.fps()
    current.configure({
      active,
      intensity: props.intensity(),
      backgroundColor: props.backgroundColor(),
      headColor: props.headColor(),
    })
    // Re-subscribe on every configure so an fps or active change takes effect immediately. The
    // renderer-level clock keeps ticking regardless of whether the node is part of a painted frame,
    // unlike Renderable.animationFps, which stops a node that a frame did not draw.
    stopTick?.()
    stopTick = undefined
    if (active && fps > 0)
      stopTick = renderer.onAnimationTick(fps, (_deltaTime, ticks, time) => current.advance(ticks, time))
  })

  return <matrix_rain ref={bind} position="absolute" left={0} top={0} width={1} height={1} zIndex={1} />
}
