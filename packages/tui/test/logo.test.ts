import { expect, test } from "bun:test"
import { logo, mark, wordmark } from "../src/logo"

const CELLS = new Set(["_", "^", "~", ",", " ", "█", "▀", "▄"])
const halves = [
  { name: "logo", art: logo },
  { name: "mark", art: mark },
  { name: "wordmark", art: wordmark },
]

test("every logo half is rectangular and uses only known cell characters", () => {
  for (const { name, art } of halves) {
    for (const [side, lines] of Object.entries({ left: art.left, right: art.right })) {
      const width = lines[0].length
      for (const line of lines) {
        expect(line.length, `${name}.${side} width`).toBe(width)
        for (const char of line) expect(CELLS.has(char), `${name}.${side} cell ${JSON.stringify(char)}`).toBe(true)
      }
    }
    expect(art.left.length, `${name} halves have equal height`).toBe(art.right.length)
  }
})

test("the home wordmark is a 2x enlargement of the compact one", () => {
  expect(wordmark.left[0].length).toBe(logo.left[0].length * 2)
  expect(wordmark.right[0].length).toBe(logo.right[0].length * 2)
})
