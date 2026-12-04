import { expect, test } from "bun:test"
import { migrateV1, parseThemeDocument, resolveThemeDocument } from "../src/tui/index.js"
import type { ThemeV1Json } from "../src/tui/v1.js"

const source: ThemeV1Json = await Bun.file(
  new URL("../../tui/src/theme/assets/opencode.json", import.meta.url),
).json()
const document = migrateV1(source)

test.each(["light", "dark"] as const)("resolves %s themes without status tokens", (mode) => {
  const theme = resolveThemeDocument(document, mode)
  expect("status" in theme.text).toBeFalse()
  expect(theme.hue.accent[800]).toBeDefined()
  expect(theme.hue.interactive[800]).toBeDefined()
})

const humus: Record<string, unknown> = await Bun.file(
  new URL("../../tui/src/theme/assets/v2/humus.json", import.meta.url),
).json()

test.each(["light", "dark"] as const)("humus resolves a distinct decorative stripe in %s", (mode) => {
  const theme = resolveThemeDocument(parseThemeDocument(humus, "humus"), mode)
  expect(theme.background.stripe.equals(theme.background.base)).toBe(false)
})

test("stripe falls back to the base background when a theme omits it", () => {
  const withoutStripe = structuredClone(humus) as { base: { background: Record<string, unknown> } }
  delete withoutStripe.base.background.stripe
  const theme = resolveThemeDocument(parseThemeDocument(withoutStripe, "test"), "dark")
  expect(theme.background.stripe.equals(theme.background.base)).toBe(true)
})
