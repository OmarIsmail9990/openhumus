import type { BorderSides, BorderStyle, ColorInput } from "@opentui/core"

export const EmptyBorder = {
  topLeft: "",
  bottomLeft: "",
  vertical: "",
  topRight: "",
  bottomRight: "",
  horizontal: " ",
  bottomT: "",
  topT: "",
  cross: "",
  leftT: "",
  rightT: "",
}

export const SplitBorder = {
  border: ["left" as const, "right" as const],
  customBorderChars: {
    ...EmptyBorder,
    vertical: "┃",
  },
}

/**
 * A full rounded frame (opentui's `rounded` style: ╭ ╮ ╰ ╯ corners). Spread into
 * a `<box>`; pair it with `borderColor`.
 */
export const RoundedBorder = {
  border: true as BorderSides[] | boolean,
  borderStyle: "rounded" as BorderStyle,
}

export type RoundedPanelOptions = {
  title?: string
  titleColor?: ColorInput
  titleAlignment?: "left" | "center" | "right"
  borderColor?: ColorInput
  backgroundColor?: ColorInput
}

/**
 * Props for a rounded panel with an inline top-border title. A title is drawn
 * right after `╭─`, so keep the surrounding spaces in the title text.
 */
export function RoundedPanel(options: RoundedPanelOptions = {}) {
  return {
    ...RoundedBorder,
    ...options,
  }
}
