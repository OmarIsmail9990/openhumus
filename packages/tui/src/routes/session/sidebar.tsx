import { useData } from "../../context/data"
import { createMemo, Show } from "solid-js"
import { useTheme } from "../../context/theme"
import { useConfig } from "../../config"
import { Slot } from "../../plugin/render"
import { getScrollAcceleration } from "../../util/scroll"
import { SESSION_SIDEBAR_WIDTH } from "../../ui/layout"
import { RoundedBorder } from "../../ui/border"

/**
 * The drawer that slides over the right column. It collects everything the old
 * sidebar showed that is not part of the Findings column: the sidebar.content
 * plugin feed (todos, context, MCP/LSP, limits, third-party plugins) and the
 * sidebar.footer onboarding. The session title and working directory moved to
 * the banner, so neither is drawn here.
 */
export function Sidebar(props: { sessionID: string; includeFindings?: boolean }) {
  const data = useData()
  const theme = useTheme()
  const config = useConfig().data
  const session = createMemo(() => data.session.get(props.sessionID))
  const scrollAcceleration = createMemo(() => getScrollAcceleration(config))

  return (
    <Show when={session()}>
      <box
        backgroundColor={theme.background.raised.base}
        width={SESSION_SIDEBAR_WIDTH}
        height="100%"
        {...RoundedBorder}
        borderColor={theme.border.base}
        paddingTop={1}
        paddingBottom={1}
        paddingLeft={2}
        paddingRight={2}
        position="relative"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <scrollbox
          flexGrow={1}
          minHeight={0}
          scrollAcceleration={scrollAcceleration()}
          // The sidebar only scrolls vertically; a horizontal bar steals a row during initial layout.
          horizontalScrollbarOptions={{ visible: false }}
          verticalScrollbarOptions={{
            // Use the content's reserved right padding instead of changing its width when the bar toggles.
            position: "absolute",
            right: 0,
            top: 0,
            width: 1,
            height: "100%",
            trackOptions: {
              backgroundColor: theme.background.raised.base,
              foregroundColor: theme.scrollbar.base,
            },
          }}
        >
          <box flexShrink={0} gap={1} paddingRight={1}>
            <Slot path="sidebar.content" input={{ sessionID: props.sessionID }} />
            <Show when={props.includeFindings}>
              <box flexDirection="column" gap={1}>
                <text fg={theme.text.muted}>
                  <b>Findings</b>
                </text>
                <Slot path="sidebar.findings" input={{ sessionID: props.sessionID }} />
              </box>
            </Show>
          </box>
        </scrollbox>

        <box flexShrink={0} gap={1} paddingTop={1}>
          <Slot path="sidebar.footer" input={{ sessionID: props.sessionID }} />
        </box>
      </box>
    </Show>
  )
}

/**
 * The right column at the full three-column layout: Findings only, from under
 * the banner down. The host collapses this column when there is nothing to show
 * (no findings) so the chat keeps the width.
 */
export function FindingsColumn(props: { sessionID: string; focused?: boolean }) {
  const theme = useTheme()
  const config = useConfig().data
  const scrollAcceleration = createMemo(() => getScrollAcceleration(config))
  return (
    <box
      width={SESSION_SIDEBAR_WIDTH}
      height="100%"
      flexShrink={0}
      {...RoundedBorder}
      borderColor={props.focused ? theme.hue.accent[400] : theme.border.base}
      backgroundColor={theme.background.raised.base}
      paddingTop={1}
      paddingBottom={1}
      paddingLeft={2}
      paddingRight={2}
      position="relative"
    >
      <box flexShrink={0} paddingBottom={1}>
        <text fg={theme.text.muted}>
          <b>Findings</b>
        </text>
      </box>
      <scrollbox
        flexGrow={1}
        minHeight={0}
        scrollAcceleration={scrollAcceleration()}
        horizontalScrollbarOptions={{ visible: false }}
        verticalScrollbarOptions={{
          position: "absolute",
          right: 0,
          top: 0,
          width: 1,
          height: "100%",
          trackOptions: {
            backgroundColor: theme.background.raised.base,
            foregroundColor: theme.scrollbar.base,
          },
        }}
      >
        <box flexGrow={1} flexDirection="column" gap={1} paddingRight={1}>
          <Slot path="sidebar.findings" input={{ sessionID: props.sessionID }} />
        </box>
      </scrollbox>
    </box>
  )
}
