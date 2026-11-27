import { describe, expect, test } from "bun:test"
import { Effect } from "effect"
import { AppNodeBuilder } from "@opencode/core/effect/app-node-builder"
import { Session } from "@opencode/core/session"
import { Tool } from "@opencode/core/tool"
import { FindingTool } from "@opencode/core/tool/plugin/finding"
import { testEffect } from "./lib/effect"
import { permissionLayer } from "./lib/permission"
import { executeTool, registerToolPlugin, toolDefinitions, toolIdentity, toolNodeReplacements } from "./lib/tool"

const sessionID = Session.ID.make("ses_finding_tool_test")
const findings = [
  { id: "F1", title: "Off-by-one in eviction", severity: "high", status: "confirmed", location: "a.ts:1" },
  { id: "F2", title: "Unhandled rejection on close", severity: "critical", status: "confirmed" },
  { id: "F3", title: "Traversal in name", severity: "medium", status: "suspected" },
] as const

const it = testEffect(AppNodeBuilder.build(Tool.node, toolNodeReplacements()))

const setup = () =>
  Effect.gen(function* () {
    yield* registerToolPlugin(FindingTool.Plugin).pipe(Effect.provide(permissionLayer({ assert: () => Effect.void })))
    return yield* Tool.Service
  })

const names = (registry: Tool.Interface) =>
  toolDefinitions(registry).pipe(Effect.map((definitions) => definitions.map((definition) => definition.name)))

describe("FindingTool", () => {
  it.effect("registers findingwrite and summarizes the update", () =>
    Effect.gen(function* () {
      const registry = yield* setup()
      expect(yield* names(registry)).toContain(FindingTool.name)
      const definition = (yield* toolDefinitions(registry)).find((tool) => tool.name === FindingTool.name)
      expect(definition?.inputSchema).toHaveProperty("properties.findings.type", "array")
      expect(
        yield* executeTool(registry, {
          sessionID,
          ...toolIdentity,
          call: { type: "tool-call", id: "call-finding", name: FindingTool.name, input: { findings } },
        }),
      ).toEqual({
        status: "completed",
        output: { findings },
        content: [{ type: "text", text: "Findings: 2 confirmed (2 high), 1 suspected" }],
        metadata: { findings },
      })
    }),
  )
})

describe("FindingTool.summarize", () => {
  test("summarizes the counts by status and high severities", () => {
    expect(FindingTool.summarize([])).toBe("Findings cleared")
    expect(FindingTool.summarize([{ id: "F1", title: "x", severity: "low", status: "dismissed" }])).toBe(
      "Findings: 0 confirmed, 1 dismissed",
    )
  })
})
