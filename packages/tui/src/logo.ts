// Render rules: "_" is a space with a shadow background, "^" a "▀" on a shadow background,
// "~" a "▀" in the shadow color and "," a "▄" in the shadow color. Row 0 is reserved for
// overhangs and every row of a half must have the same length as the others.
export const logo = {
  left: ["               ", "█  █ █  █ █▀▄▀█", "█▀▀█ █__█ █ ^ █", "▀  ▀ ▀▀▀▀ ▀   ▀"],
  right: ["         ", "█  █ █▀▀▀", "█__█ ▀▀▀█", "▀▀▀▀ ▀▀▀▀"],
}

// The enlarged two-tone wordmark shown on the home screen. Same render rules as
// `logo`, produced by scaling the half-block cells 2x, with the reserved overhang
// rows trimmed so the art can sit closer to the top of the view.
export const wordmark = {
  left: [
    "██    ██  ██    ██  ██▀▀  ▀▀██",
    "██    ██  ██    ██  ██  ▄▄  ██",
    "██▀▀▀▀██  ██____██  ██  ^^  ██",
    "██    ██  ██____██  ██  __  ██",
    "▀▀    ▀▀  ▀▀▀▀▀▀▀▀  ▀▀      ▀▀",
  ],
  right: [
    "██    ██  ██▀▀▀▀▀▀",
    "██    ██  ██      ",
    "██____██  ▀▀▀▀▀▀██",
    "██____██        ██",
    "▀▀▀▀▀▀▀▀  ▀▀▀▀▀▀▀▀",
  ],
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
