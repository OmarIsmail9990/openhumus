import { TextAttributes } from "@opentui/core"
import { useTerminalDimensions } from "@opentui/solid"
import { withTimestampedFallback } from "@opencode/util/session-title-fallback"
import { createMemo, Show } from "solid-js"
import { useConfig } from "../config"
import { useData } from "../context/data"
import { usePathFormatter } from "../context/path-format"
import { useTheme } from "../context/theme"
import { SESSION_FINDINGS_MIN_WIDTH } from "../ui/layout"

/**
 * The full-width session banner: the session title with an accent block marker
 * on the left, the working directory and git branch below, and a Findings count
 * badge on the right once the Findings column folds into the drawer. This
 * replaces the title/path/branch information that used to be split across the
 * sidebar header and its footer.
 */
export function SessionBanner(props: { sessionID: string; findingsCount?: number }) {
  const data = useData()
  const theme = useTheme()
  const config = useConfig().data
  const paths = usePathFormatter()
  const dimensions = useTerminalDimensions()
  // The title stays on one line; the path and branch share the row when there is room, and drop
  // below the narrow/short thresholds so the row never wraps into a second line.
  const compact = () => dimensions().width < 80 || dimensions().height < 24
  // The badge stands in for the Findings column, so it appears only when that column is folded
  // away (narrow width) and findings remain, unless the sidebar is hidden in config.
  const badgeVisible = () =>
    (props.findingsCount ?? 0) > 0 &&
    config.session?.sidebar !== "hide" &&
    dimensions().width < SESSION_FINDINGS_MIN_WIDTH

  const session = createMemo(() => data.session.get(props.sessionID))
  const title = createMemo(() => {
    const value = session()
    return value ? withTimestampedFallback(value) : "New session"
  })
  const directory = createMemo(() => {
    const value = session()
    return value ? paths.format(value.location.directory) : paths.format()
  })
  const branch = createMemo(() => {
    const location = session()?.location
    if (!location) return
    return data.location.vcs.info(location)?.branch.current
  })

  return (
    <box
      width="100%"
      flexShrink={0}
      flexDirection="row"
      gap={1}
      minWidth={0}
      paddingLeft={1}
      paddingRight={1}
    >
      <text fg={theme.hue.accent[400]} flexShrink={0}>
        █
      </text>
      <text
        fg={theme.hue.accent[200]}
        attributes={TextAttributes.BOLD}
        wrapMode="none"
        flexGrow={1}
        flexShrink={1}
      >
        {title()}
      </text>
      <Show when={!compact()}>
        <text fg={theme.text.muted} wrapMode="none" flexShrink={1}>
          {directory()}
        </text>
        <Show when={branch()}>
          {(value) => (
            <text fg={theme.text.muted} wrapMode="none" flexShrink={0}>
              :: {value()}
            </text>
          )}
        </Show>
      </Show>
      <Show when={badgeVisible()}>
        <text fg={theme.text.feedback.warning.base} wrapMode="none" flexShrink={0}>
          ◆ {props.findingsCount} findings
        </text>
      </Show>
    </box>
  )
}
