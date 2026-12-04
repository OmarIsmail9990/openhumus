import { RGBA, TextAttributes } from "@opentui/core"
import { For, type JSX } from "solid-js"
import { useTerminalDimensions } from "@opentui/solid"
import { useTheme } from "../context/theme"
import { tint } from "../theme/color"
import { logo, mark, wordmark } from "../logo"

// Smallest terminal width each layout needs, including Home's side padding.
// The compact wordmark keeps its historical breakpoints; the large one is sized
// from its own art so the two halves fit side by side before they stack.
const LARGE_SIDE_MIN = wordmark.left[0].length + wordmark.right[0].length + 1 + 4
const LARGE_STACK_MIN = Math.max(wordmark.left[0].length, wordmark.right[0].length) + 4
const COMPACT_SIDE_MIN = 44
const COMPACT_STACK_MIN = 22

type Art = { readonly left: readonly string[]; readonly right: readonly string[] }

export function Logo() {
  const theme = useTheme()
  const dimensions = useTerminalDimensions()
  const accent = () => theme.hue.accent[400]

  const renderLine = (line: string, fg: RGBA, bold: boolean): JSX.Element[] => {
    const shadow = tint(theme.background.base, fg, 0.25)
    const attrs = bold ? TextAttributes.BOLD : undefined
    return Array.from(line).map((char) => {
      if (char === "_") {
        return (
          <text fg={fg} bg={shadow} attributes={attrs} selectable={false}>
            {" "}
          </text>
        )
      }
      if (char === "^") {
        return (
          <text fg={fg} bg={shadow} attributes={attrs} selectable={false}>
            ▀
          </text>
        )
      }
      if (char === "~") {
        return (
          <text fg={shadow} attributes={attrs} selectable={false}>
            ▀
          </text>
        )
      }
      if (char === ",") {
        return (
          <text fg={shadow} attributes={attrs} selectable={false}>
            ▄
          </text>
        )
      }
      return (
        <text fg={fg} attributes={attrs} selectable={false}>
          {char}
        </text>
      )
    })
  }

  const glyph = (art: Art) => (
    <box>
      <For each={art.left}>
        {(line, index) => (
          <box flexDirection="row" gap={1}>
            <box flexDirection="row">{renderLine(line, theme.text.muted, false)}</box>
            <box flexDirection="row">{renderLine(art.right[index()], accent(), true)}</box>
          </box>
        )}
      </For>
    </box>
  )

  const stacked = (art: Art) => (
    <box>
      <For each={art.left}>{(line) => <box flexDirection="row">{renderLine(line, theme.text.muted, false)}</box>}</For>
      <For each={art.right}>{(line) => <box flexDirection="row">{renderLine(line, accent(), true)}</box>}</For>
    </box>
  )

  const markOnly = () => (
    <box>
      <For each={mark.right.slice(1)}>
        {(line) => <box flexDirection="row">{renderLine(line, accent(), true)}</box>}
      </For>
    </box>
  )

  const view = () => {
    const { width, height } = dimensions()
    if (height < 12) return null
    // Roomy terminals get the enlarged wordmark; cramped ones keep the compact art
    // so the taller logo cannot push the prompt off screen.
    const [art, side, stack] =
      height >= 20 ? [wordmark, LARGE_SIDE_MIN, LARGE_STACK_MIN] : [logo, COMPACT_SIDE_MIN, COMPACT_STACK_MIN]
    if (width < stack) return markOnly()
    return width < side ? stacked(art) : glyph(art)
  }

  return <box>{view()}</box>
}
