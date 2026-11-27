import { TextAttributes } from "@opentui/core"
import type { ResolvedTheme } from "@opencode/theme/tui"
import { findingMarker, type Finding } from "../util/finding"

export function FindingItem(props: { theme: ResolvedTheme; finding: Finding }) {
  const marker = () => {
    if (props.finding.status === "dismissed") return props.theme.text.faint
    if (props.finding.severity === "critical" || props.finding.severity === "high")
      return props.theme.text.feedback.error.base
    if (props.finding.severity === "medium") return props.theme.text.feedback.warning.base
    return props.theme.text.feedback.info.base
  }
  const title = () => {
    if (props.finding.status === "dismissed") return props.theme.text.faint
    if (props.finding.status === "suspected") return props.theme.text.muted
    return props.theme.text.base
  }

  return (
    <box flexDirection="row" gap={0}>
      <text flexShrink={0} fg={marker()}>
        {findingMarker(props.finding.severity)}{" "}
      </text>
      <text
        flexGrow={1}
        wrapMode="word"
        fg={title()}
        attributes={props.finding.status === "dismissed" ? TextAttributes.STRIKETHROUGH : undefined}
      >
        {props.finding.title}
        {props.finding.location ? <span style={{ fg: props.theme.text.faint }}> {props.finding.location}</span> : null}
      </text>
    </box>
  )
}
