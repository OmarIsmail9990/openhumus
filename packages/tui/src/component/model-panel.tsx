import { TextAttributes } from "@opentui/core"
import { createMemo, Show } from "solid-js"
import { useData } from "../context/data"
import { useLocal } from "../context/local"
import { useTheme } from "../context/theme"
import { contextUsage } from "../util/session"
import { RoundedPanel } from "../ui/border"

const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
})

/**
 * The compact model readout docked under the session tabs. Shows the selected
 * model, its provider and reasoning/variant selection, and — when a session is
 * given — context tokens and spend. Everything here used to live in the footer
 * status line and the sidebar.
 */
export function ModelPanel(props: { sessionID?: string; width?: number }) {
  const theme = useTheme()
  const local = useLocal()
  const data = useData()

  const parsed = createMemo(() => local.model.parsed())
  const detail = createMemo(() => {
    const variant = local.model.variant.current()
    if (variant) return `reasoning · ${variant}`
    const speed = local.model.speed.current()
    if (speed) return `speed · ${speed}`
    return parsed().reasoning ? "reasoning" : undefined
  })
  const usage = createMemo(() => {
    const sessionID = props.sessionID
    if (!sessionID) return
    const session = data.session.get(sessionID)
    const value = contextUsage(
      data.session.message.list(sessionID),
      data.location.model.list(session?.location),
      session?.revert?.messageID,
    )
    const cost = data.session.cost(sessionID)
    if (!value && cost <= 0) return
    const percent = value?.percent
    return {
      context: value ? (percent === undefined ? `${value.tokens.toLocaleString()} tok` : `${percent}% · ${value.tokens.toLocaleString()} tok`) : undefined,
      cost: cost > 0 ? money.format(cost) : undefined,
    }
  })

  return (
    <box width={props.width} flexShrink={0} {...RoundedPanel({ title: " Model ", titleColor: theme.text.muted })}>
      <box paddingLeft={1} paddingRight={1} gap={0}>
        <text fg={theme.text.base} attributes={TextAttributes.BOLD} wrapMode="none">
          {parsed().model}
        </text>
        <text fg={theme.text.muted} wrapMode="none">
          {parsed().provider}
          <Show when={detail()}>{(value) => <span> · {value()}</span>}</Show>
        </text>
        <Show when={usage()}>
          {(value) => (
            <>
              <Show when={value().context}>
                <text fg={theme.text.muted} wrapMode="none">
                  {value().context}
                </text>
              </Show>
              <Show when={value().cost}>
                <text fg={theme.text.muted} wrapMode="none">
                  {value().cost} spent
                </text>
              </Show>
            </>
          )}
        </Show>
      </box>
    </box>
  )
}
