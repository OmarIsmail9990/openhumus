import { Plugin } from "@opencode/plugin/tui"
import { createMemo, For, Show } from "solid-js"
import { FindingItem } from "../../component/finding-item"
import { severityOrder, statusOrder, type FindingStatus } from "../../util/finding"

export function SidebarFindings(props: { context: Plugin.Context; sessionID: string }) {
  const [view, updateView] = props.context.storage.store("view", { initial: { open: true } })
  const theme = props.context.theme
  const list = createMemo(() => {
    const location = props.context.data.session.get(props.sessionID)?.location
    return (props.context.data.location.finding.list(location) ?? []).toSorted(
      (left, right) =>
        statusOrder.indexOf(left.status) - statusOrder.indexOf(right.status) ||
        severityOrder.indexOf(left.severity) - severityOrder.indexOf(right.severity),
    )
  })
  const summary = createMemo(() => {
    const count = (status: FindingStatus) => list().filter((finding) => finding.status === status).length
    return statusOrder.flatMap((status) => (count(status) ? [`${count(status)} ${status}`] : [])).join(" · ")
  })

  return (
    <Show when={list().length > 0}>
      <box>
        <box
          flexDirection="row"
          gap={1}
          onMouseDown={() => {
            if (list().length <= 2) return
            void updateView((draft) => {
              draft.open = !draft.open
            }).catch((error) => console.error("Failed to persist findings sidebar state", error))
          }}
        >
          <Show when={list().length > 2}>
            <text fg={theme.text.base}>{view.open ? "▼" : "▶"}</text>
          </Show>
          <text fg={theme.text.base}>
            <b>Findings</b>
            <Show when={list().length > 2 && !view.open}>
              <span style={{ fg: theme.text.muted }}> ({summary()})</span>
            </Show>
          </text>
        </box>
        <Show when={list().length <= 2 || view.open}>
          <For each={list()}>{(finding) => <FindingItem theme={theme} finding={finding} />}</For>
        </Show>
      </box>
    </Show>
  )
}

export default Plugin.define({
  id: "opencode.sidebar.findings",
  setup(context) {
    context.ui.slot({
      append: "sidebar.content",
      render: (props) => <SidebarFindings context={context} sessionID={props.sessionID} />,
    })
  },
})
