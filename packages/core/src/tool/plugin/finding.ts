export * as FindingTool from "./finding.js"

import { ToolFailure } from "@opencode/ai/effect"
import type { Context } from "@opencode/plugin/effect/plugin"
import { Effect, Schema } from "effect"
import { Permission } from "../../permission.js"
import DESCRIPTION from "../findingwrite.txt"

export const name = "findingwrite"

export const Severity = Schema.Literals(["critical", "high", "medium", "low", "info"]).annotate({
  description: "How severe the defect is if it is real",
})
export type Severity = typeof Severity.Type

export const Status = Schema.Literals(["suspected", "confirmed", "dismissed"]).annotate({
  description: "Where the finding stands: suspected is a lead, confirmed is backed by evidence, dismissed is ruled out",
})
export type Status = typeof Status.Type

export const Info = Schema.Struct({
  id: Schema.String.annotate({ description: "Stable short identifier for the finding, such as F1" }),
  title: Schema.String.annotate({ description: "Short summary of the defect" }),
  severity: Severity,
  status: Status,
  location: Schema.optionalKey(Schema.String).annotate({
    description: "Where the defect lives, such as packages/core/src/foo.ts:123",
  }),
  detail: Schema.optionalKey(Schema.String).annotate({
    description: "One or two sentences on how it fails",
  }),
})
export type Info = typeof Info.Type

export const Input = Schema.Struct({
  findings: Schema.Array(Info).annotate({ description: "The updated finding list" }),
})

export const Output = Schema.Struct({
  findings: Schema.Array(Info),
})
export type Output = typeof Output.Type

export const summarize = (findings: ReadonlyArray<Info>) => {
  if (findings.length === 0) return "Findings cleared"
  const count = (status: Status) => findings.filter((finding) => finding.status === status).length
  const confirmed = findings.filter((finding) => finding.status === "confirmed").length
  const high = findings.filter(
    (finding) => finding.status === "confirmed" && (finding.severity === "critical" || finding.severity === "high"),
  ).length
  const counts = [
    `${confirmed} confirmed${high ? ` (${high} high)` : ""}`,
    ...(["suspected", "dismissed"] as const).flatMap((status) => (count(status) ? [`${count(status)} ${status}`] : [])),
  ].join(", ")
  return `Findings: ${counts}`
}

export const Plugin = {
  id: "opencode.tool.finding",
  effect: Effect.fn("FindingTool.Plugin")(function* (ctx: Context) {
    const permission = yield* Permission.Service
    yield* ctx.tool
      .transform((editor) => {
        editor.add({
          name,
          options: { codemode: false },
          description: DESCRIPTION,
          input: Input,
          output: Output,
          execute: (input, context) =>
            permission
              .assert({
                action: name,
                resources: ["*"],
                save: ["*"],
                ...Permission.invocation(context),
              })
              .pipe(
                Effect.mapError((error) => new ToolFailure({ message: "Unable to update findings", error })),
                Effect.as({
                  output: { findings: input.findings },
                  content: summarize(input.findings),
                  metadata: { findings: input.findings },
                }),
              ),
        })
      })
      .pipe(Effect.orDie)
  }),
}
