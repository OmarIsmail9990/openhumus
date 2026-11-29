import { expect, test } from "bun:test"
import { BoxRenderable, RGBA, TextRenderable } from "@opentui/core"
import { createTestRenderer } from "@opentui/core/testing"
import { MATRIX_GLYPHS, MatrixRainRenderable } from "../../src/component/matrix-rain"
import { stringWidth } from "../../src/util/string-width"

const BASE = RGBA.fromInts(10, 12, 20, 255)
const HEAD = RGBA.fromInts(255, 255, 255, 255)

function configure(node: MatrixRainRenderable, active: boolean) {
  node.configure({
    active,
    intensity: "normal",
    backgroundColor: BASE,
    headColor: HEAD,
  })
}

function rainGlyphs(frame: string) {
  return [...frame].filter((char) => MATRIX_GLYPHS.includes(char))
}

async function scene(width: number, height: number) {
  const setup = await createTestRenderer({ width, height })
  const root = new BoxRenderable(setup.renderer, { width, height, backgroundColor: BASE })
  setup.renderer.root.add(root)
  const node = new MatrixRainRenderable(setup.renderer, { width: 1, height: 1, position: "absolute", left: 0, top: 0 })
  setup.renderer.addPostProcessFn(node.paint)
  return { setup, root, node, [Symbol.asyncDispose]: () => setup.dispose() }
}

test("the rain is only the film's binary glyphs, each exactly one cell wide", () => {
  expect(MATRIX_GLYPHS).toEqual(["0", "1"])
  expect(MATRIX_GLYPHS.every((glyph) => stringWidth(glyph) === 1)).toBe(true)
})

test("draws nothing while disabled", async () => {
  await using context = await scene(40, 12)
  configure(context.node, false)
  for (let tick = 0; tick <= 60; tick++) context.node.advance(1, tick * 100)
  await context.setup.renderOnce()
  expect(rainGlyphs(context.setup.captureCharFrame())).toEqual([])
})

test("falls binary glyphs after advancing ticks", async () => {
  await using context = await scene(48, 16)
  configure(context.node, true)
  for (let tick = 0; tick <= 120; tick++) context.node.advance(1, tick * 100)
  await context.setup.renderOnce()
  const frame = context.setup.captureCharFrame()
  expect(rainGlyphs(frame).length).toBeGreaterThan(0)
  const painted = [...frame].filter((char) => char.trim() !== "")
  expect(painted.every((char) => char === "0" || char === "1")).toBe(true)
})

test("clears the glyphs it painted when disabled", async () => {
  await using context = await scene(40, 12)
  configure(context.node, true)
  for (let tick = 0; tick <= 120; tick++) context.node.advance(1, tick * 100)
  await context.setup.renderOnce()
  expect(rainGlyphs(context.setup.captureCharFrame()).length).toBeGreaterThan(0)
  configure(context.node, false)
  await context.setup.renderOnce()
  expect(rainGlyphs(context.setup.captureCharFrame())).toEqual([])
})

test("never paints over a panel that sets its own background", async () => {
  await using context = await scene(48, 16)
  const panel = new BoxRenderable(context.setup.renderer, {
    position: "absolute",
    left: 0,
    top: 0,
    width: 48,
    height: 1,
    backgroundColor: RGBA.fromInts(120, 40, 60, 255),
  })
  panel.add(new TextRenderable(context.setup.renderer, { content: "PANEL", fg: RGBA.fromInts(255, 255, 255, 255) }))
  context.setup.renderer.root.add(panel)
  configure(context.node, true)
  for (let tick = 0; tick <= 120; tick++) context.node.advance(1, tick * 100)
  await context.setup.renderOnce()
  const lines = context.setup.captureCharFrame().split("\n")
  expect(lines[0]).toContain("PANEL")
  expect(rainGlyphs(lines[0]!)).toEqual([])
})

test("reallocates its columns after a resize", async () => {
  await using context = await scene(48, 16)
  configure(context.node, true)
  for (let tick = 0; tick <= 40; tick++) context.node.advance(1, tick * 100)
  context.setup.resize(20, 8)
  for (let tick = 41; tick <= 90; tick++) context.node.advance(1, tick * 100)
  await expect(context.setup.renderOnce()).resolves.toBeUndefined()
})

test("leaves renderer.idle() resolvable with the rain on", async () => {
  await using context = await scene(40, 12)
  context.setup.renderer.root.add(context.node)
  configure(context.node, true)
  const stop = context.setup.renderer.onAnimationTick(30, (_delta, ticks, time) => context.node.advance(ticks, time))
  await new Promise((resolve) => setTimeout(resolve, 150))
  stop()
  const result = await Promise.race([
    context.setup.renderer.idle().then(() => "idle"),
    new Promise<string>((resolve) => setTimeout(() => resolve("timeout"), 2000)),
  ])
  expect(result).toBe("idle")
})

test("keeps ticking on the renderer clock while active", async () => {
  await using context = await scene(40, 12)
  context.setup.renderer.root.add(context.node)
  configure(context.node, true)
  let ticks = 0
  const stop = context.setup.renderer.onAnimationTick(30, (_delta, count, time) => {
    ticks += count
    context.node.advance(count, time)
  })
  await new Promise((resolve) => setTimeout(resolve, 300))
  stop()
  expect(ticks).toBeGreaterThan(5)
})
