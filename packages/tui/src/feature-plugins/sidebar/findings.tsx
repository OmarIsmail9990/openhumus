import { Plugin } from "@opencode/plugin/tui"
import { createMemo, For } from "solid-js"
import { FindingItem } from "../../component/finding-item"
import { severityOrder, statusOrder } from "../../util/finding"

/**
 * The Findings list, rendered inside the host's Findings column. The column
 * owns the panel title, so this renders only the entries (already sorted by
 * status then severity).
 */
export function SidebarFindings(props: { context: Plugin.Context; sessionID: string }) {
  const theme = props.context.theme
  const list = createMemo(() => {
    const location = props.context.data.session.get(props.sessionID)?.location
    return (props.context.data.location.finding.list(location) ?? [])
      .filter((finding) => finding.sessionID === props.sessionID)
      .toSorted(
        (left, right) =>
          statusOrder.indexOf(left.status) - statusOrder.indexOf(right.status) ||
          severityOrder.indexOf(left.severity) - severityOrder.indexOf(right.severity),
      )
  })

  return (
    <For each={list()}>{(finding) => <FindingItem theme={theme} finding={finding} />}</For>
  )
}

export default Plugin.define({
  id: "opencode.sidebar.findings",
  setup(context) {
    context.ui.slot({
      append: "sidebar.findings",
      render: (props) => <SidebarFindings context={context} sessionID={props.sessionID} />,
    })
  },
})
