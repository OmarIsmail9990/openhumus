import type { Plugin } from "@opencode/plugin/tui"
import { useTerminalDimensions } from "@opentui/solid"
import { createSignal, For } from "solid-js"
import { SidebarFindings } from "../../sidebar/findings"
import type { FindingInfo, FindingSeverity, FindingStatus } from "../../../util/finding"
import type { Story } from "./index"
import { StoryFooter } from "./footer"

const statuses: FindingStatus[] = ["suspected", "confirmed", "dismissed"]
const severities: FindingSeverity[] = ["info", "low", "medium", "high", "critical"]

const at = (millis: number) => ({ created: millis, updated: millis })

const initial: FindingInfo[] = [
  {
    id: "fnd_1",
    sessionID: "fixture-session",
    title: "Off-by-one evicts the newest cache entry",
    severity: "high",
    status: "confirmed",
    location: { file: "packages/util/src/single-flight.ts", line: 42 },
    detail: "The loop drops the entry it just inserted.",
    evidence: [{ note: "Reproduced with bun test single-flight.", time: { created: 0 } }],
    verification: [{ verdict: "confirmed", note: "Reproduced on main.", time: { created: 0 } }],
    time: at(0),
  },
  {
    id: "fnd_2",
    sessionID: "fixture-session",
    title: "Rejected promise from stream close is unhandled",
    severity: "critical",
    status: "confirmed",
    location: { file: "packages/core/src/session/runner.ts", line: 210 },
    detail: "Closing the stream rejects after the runner stops listening.",
    evidence: [{ note: "Triggered with a failing provider.", time: { created: 0 } }],
    verification: [{ verdict: "confirmed", time: { created: 0 } }],
    time: at(0),
  },
  {
    id: "fnd_3",
    sessionID: "fixture-session",
    title: "Worktree name allows path traversal",
    severity: "medium",
    status: "suspected",
    location: { file: "packages/core/src/worktree.ts", line: 88 },
    evidence: [],
    verification: [],
    time: at(0),
  },
  {
    id: "fnd_4",
    sessionID: "fixture-session",
    title: "Documented retry count does not match behavior",
    severity: "low",
    status: "dismissed",
    location: { file: "docs/retry.md", line: 12 },
    evidence: [],
    verification: [{ verdict: "dismissed", note: "The docs match the code after all.", time: { created: 0 } }],
    time: at(0),
  },
]

function FindingStory(props: { context: Plugin.Context }) {
  const dimensions = useTerminalDimensions()
  const theme = props.context.theme
  const [findings, setFindings] = createSignal<FindingInfo[]>(initial)
  const [selected, setSelected] = createSignal(0)
  const fixture: Plugin.Context = {
    ...props.context,
    data: {
      ...props.context.data,
      session: {
        ...props.context.data.session,
        get: () => undefined,
      },
      location: {
        ...props.context.data.location,
        finding: {
          ...props.context.data.location.finding,
          list: () => findings(),
        },
      },
    },
  }
  const cycle = (key: "status" | "severity") =>
    setFindings((list) =>
      list.map((finding, index) => {
        if (index !== selected()) return finding
        if (key === "status") {
          const next = statuses[(statuses.indexOf(finding.status) + 1) % statuses.length]
          return { ...finding, status: next }
        }
        const next = severities[(severities.indexOf(finding.severity) + 1) % severities.length]
        return { ...finding, severity: next }
      }),
    )

  props.context.keymap.layer(() => ({
    commands: [
      {
        bind: "escape",
        title: "Back to storybook",
        group: "Storybook",
        run: () => props.context.ui.router.navigate({ type: "plugin", name: "storybook" }),
      },
      {
        bind: "up,k",
        title: "Previous finding",
        group: "Storybook",
        run: () => setSelected((index) => Math.max(0, index - 1)),
      },
      {
        bind: "down,j",
        title: "Next finding",
        group: "Storybook",
        run: () => setSelected((index) => Math.min(findings().length - 1, index + 1)),
      },
      { bind: "s", title: "Cycle status", group: "Storybook", run: () => cycle("status") },
      { bind: "v", title: "Cycle severity", group: "Storybook", run: () => cycle("severity") },
      {
        bind: "a",
        title: "Add finding",
        group: "Storybook",
        run: () =>
          setFindings((list) => [
            ...list,
            {
              id: `fnd_${list.length + 1}`,
              sessionID: "fixture-session",
              title: `Follow-up finding ${list.length + 1} with a longer title that wraps`,
              severity: "medium" as FindingSeverity,
              status: "suspected" as FindingStatus,
              location: { file: "packages/core/src/example.ts", line: 1 },
              evidence: [],
              verification: [],
              time: at(0),
            },
          ]),
      },
      {
        bind: "x",
        title: "Clear findings",
        group: "Storybook",
        run: () => {
          setFindings([])
          setSelected(0)
        },
      },
      {
        bind: "r",
        title: "Reset",
        group: "Storybook",
        run: () => {
          setFindings(initial)
          setSelected(0)
        },
      },
    ],
  }))

  return (
    <box width={dimensions().width} height={dimensions().height} backgroundColor={theme.background.base}>
      <box flexDirection="row" flexGrow={1} paddingTop={1} paddingLeft={2} paddingRight={2} gap={4}>
        <box flexGrow={1} flexDirection="column">
          <text fg={theme.text.base}>Fixture findings</text>
          <box height={1} />
          <For each={findings()}>
            {(finding, index) => (
              <text fg={index() === selected() ? theme.text.formfield.selected : theme.text.muted}>
                {index() === selected() ? "› " : "  "}
                {finding.status.padEnd(10)} {finding.severity.padEnd(9)} {finding.title}
              </text>
            )}
          </For>
        </box>
        <box width={38} flexShrink={0} backgroundColor={theme.background.raised.base} padding={1}>
          <SidebarFindings context={fixture} sessionID="fixture-session" />
        </box>
      </box>
      <StoryFooter
        context={props.context}
        title="storybook / findings sidebar"
        details={[`${findings().length} findings`]}
        message="Hidden when there are no findings"
        controls={[
          { shortcut: "↑↓", label: "select" },
          { shortcut: "s", label: "cycle status" },
          { shortcut: "v", label: "cycle severity" },
          { shortcut: "a", label: "add" },
          { shortcut: "x", label: "clear" },
          { shortcut: "r", label: "reset" },
          { shortcut: "esc", label: "back" },
        ]}
      />
    </box>
  )
}

export const findingStory: Story = {
  id: "finding",
  title: "Findings sidebar",
  render: (context) => <FindingStory context={context} />,
}
