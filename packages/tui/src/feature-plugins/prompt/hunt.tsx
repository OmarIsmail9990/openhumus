import { Plugin } from "@opencode/plugin/tui"
import { TextAttributes, type ScrollBoxRenderable } from "@opentui/core"
import { useKeyboard, useTerminalDimensions } from "@opentui/solid"
import { createMemo, For, Show } from "solid-js"
import { DIALOG_INSET, DialogBleed, DialogFooter, DialogHeader, DialogLayout } from "../../ui/dialog"
import { useTheme } from "../../context/theme"
import { formatFindingLocation, severityOrder, statusOrder, type FindingInfo } from "../../util/finding"

const byPriority = (left: FindingInfo, right: FindingInfo) =>
  statusOrder.indexOf(left.status) - statusOrder.indexOf(right.status) ||
  severityOrder.indexOf(left.severity) - severityOrder.indexOf(right.severity)

function ReportDialog(props: { findings: readonly FindingInfo[]; onClose: () => void }) {
  const theme = useTheme()
  const surface = theme.surface("dialog")
  const dimensions = useTerminalDimensions()
  const maxHeight = createMemo(() => Math.max(8, Math.floor(dimensions().height * 0.6)))
  const list = createMemo(() => [...props.findings].sort(byPriority))
  let scroll: ScrollBoxRenderable | undefined

  useKeyboard((event) => {
    if (!scroll) return
    if (event.name === "up" || event.name === "k") return scroll.scrollBy(-1)
    if (event.name === "down" || event.name === "j") return scroll.scrollBy(1)
    if (event.name === "pageup") return scroll.scrollBy(-maxHeight())
    if (event.name === "pagedown") return scroll.scrollBy(maxHeight())
    if (event.name === "home") return scroll.scrollTo(0)
    if (event.name === "end") return scroll.scrollTo(scroll.scrollHeight)
  })

  const marker = (finding: FindingInfo) => {
    if (finding.status === "dismissed") return theme.text.faint
    if (finding.severity === "critical" || finding.severity === "high") return theme.text.feedback.error.base
    if (finding.severity === "medium") return theme.text.feedback.warning.base
    return theme.text.feedback.info.base
  }

  return (
    <DialogLayout
      header={
        <DialogHeader
          titleView={
            <text attributes={TextAttributes.BOLD} fg={surface.text.base} flexShrink={0}>
              /hunt-report
            </text>
          }
        >
          <text fg={surface.text.muted} flexGrow={1} truncate>
            {props.findings.length} recorded
          </text>
        </DialogHeader>
      }
      footer={{ actions: { primary: [{ title: "close", key: "esc", onTrigger: props.onClose }] } }}
      legacyFooter={<DialogFooter actions={{ secondary: [{ title: "close", key: "esc" }] }} />}
    >
      <DialogBleed>
        <scrollbox ref={(element: ScrollBoxRenderable) => (scroll = element)} maxHeight={maxHeight()} contentOptions={{ minHeight: 0 }}>
          <box paddingLeft={DIALOG_INSET} paddingRight={DIALOG_INSET} paddingTop={1} paddingBottom={1} gap={1}>
            <For each={list()}>
              {(finding) => (
                <box flexDirection="column">
                  <text wrapMode="word">
                    <span style={{ fg: marker(finding), attributes: TextAttributes.BOLD }}>
                      [{finding.severity}] {finding.status}
                    </span>
                    <span
                      style={{
                        fg: finding.status === "confirmed" ? surface.text.base : surface.text.muted,
                        attributes: finding.status === "dismissed" ? TextAttributes.STRIKETHROUGH : undefined,
                      }}
                    >
                      {" "}
                      {finding.title}
                    </span>
                    <span style={{ fg: surface.text.faint }}> ({formatFindingLocation(finding.location)})</span>
                  </text>
                  <Show when={finding.detail}>
                    <text wrapMode="word" fg={surface.text.muted}>
                      {finding.detail}
                    </text>
                  </Show>
                  <For each={finding.evidence}>
                    {(evidence) => (
                      <text wrapMode="word" fg={surface.text.muted}>
                        · {evidence.note}
                      </text>
                    )}
                  </For>
                  <For each={finding.verification}>
                    {(verification) => (
                      <text wrapMode="word" fg={surface.text.muted}>
                        ✓ {verification.verdict}
                        {verification.note ? `: ${verification.note}` : ""}
                      </text>
                    )}
                  </For>
                </box>
              )}
            </For>
          </box>
        </scrollbox>
      </DialogBleed>
    </DialogLayout>
  )
}

export default Plugin.define({
  id: "opencode.hunt",
  setup(context) {
    const locationOf = (sessionID: string) => context.data.session.get(sessionID)?.location

    context.ui.slot({
      append: "app",
      render() {
        context.keymap.layer(() => ({
          mode: "global",
          commands: [
            {
              id: "hunt.report",
              title: "Hunt findings report",
              description: "Show every finding recorded in this session with its evidence and verification",
              group: "Session",
              palette: true,
              slash: { name: "hunt-report" },
              run() {
                const route = context.ui.router.current()
                if (route.type !== "session") {
                  context.ui.toast.show({ message: "Open a session first", variant: "warning" })
                  return
                }
                const location = locationOf(route.sessionID)
                if (!location) {
                  context.ui.toast.show({ message: "Session location is unavailable", variant: "warning" })
                  return
                }
                const findings = (context.data.location.finding.list(location) ?? []).filter(
                  (finding) => finding.sessionID === route.sessionID,
                )
                if (findings.length === 0) {
                  context.ui.toast.show({ message: "No findings recorded in this session", variant: "info" })
                  return
                }
                context.ui.dialog.show(() => <ReportDialog findings={findings} onClose={() => context.ui.dialog.clear()} />)
                context.ui.dialog.set({ size: "large", centered: true })
              },
            },
            {
              id: "hunt.clear",
              title: "Clear Hunt findings",
              description: "Delete every finding recorded in this session",
              group: "Session",
              palette: true,
              slash: { name: "hunt-clear" },
              async run() {
                const route = context.ui.router.current()
                if (route.type !== "session") {
                  context.ui.toast.show({ message: "Open a session first", variant: "warning" })
                  return
                }
                const location = locationOf(route.sessionID)
                if (!location) {
                  context.ui.toast.show({ message: "Session location is unavailable", variant: "warning" })
                  return
                }
                const confirmed = await context.ui.dialog.confirm({
                  title: "/hunt-clear",
                  message: "Delete every finding recorded in this session?",
                  label: { confirm: "clear" },
                })
                if (!confirmed) return
                await context.client.finding
                  .clear({ location: { directory: location.directory }, sessionID: route.sessionID })
                  .then(() => {
                    context.data.location.finding.invalidate(location)
                    return context.data.location.finding.sync(location)
                  })
                  .then(() => context.ui.toast.show({ message: "Findings cleared", variant: "success" }))
                  .catch((cause: unknown) =>
                    context.ui.toast.show({ message: `Could not clear findings: ${String(cause)}`, variant: "error" }),
                  )
              },
            },
          ],
        }))
        return null
      },
    })
  },
})
