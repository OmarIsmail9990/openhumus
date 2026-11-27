// Render rules: "_" is a space with a shadow background, "^" a "▀" on a shadow background,
// "~" a "▀" in the shadow color and "," a "▄" in the shadow color. Row 0 is reserved for
// overhangs and every row of a half must have the same length as the others.
export const logo = {
  left: ["               ", "█  █ █  █ █▀▄▀█", "█▀▀█ █__█ █ ^ █", "▀  ▀ ▀▀▀▀ ▀   ▀"],
  right: ["         ", "█  █ █▀▀▀", "█__█ ▀▀▀█", "▀▀▀▀ ▀▀▀▀"],
}

// The small "H" used when the terminal is too narrow for the wordmark.
export const mark: { readonly left: readonly string[]; readonly right: readonly string[] } = {
  left: ["   ", "█ █", "█▀█", "▀ ▀"],
  right: ["   ", "█ █", "█▀█", "▀ ▀"],
}

export const go = {
  left: ["    ", "█▀▀▀", "█_^█", "▀▀▀▀"],
  right: ["    ", "█▀▀█", "█__█", "▀▀▀▀"],
}
