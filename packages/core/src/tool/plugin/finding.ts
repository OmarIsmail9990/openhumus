export * as FindingTool from "./finding.js"

import { ToolFailure } from "@opencode/ai/effect"
import type { Context } from "@opencode/plugin/effect/plugin"
import { Effect, Schema } from "effect"
import { Agent } from "../../agent.js"
import { Config } from "../../config.js"
import { Finding } from "../../finding.js"
import { Location } from "../../location.js"
import { Permission } from "../../permission.js"
import { Session } from "../../session.js"
import { SessionSchema } from "../../session/schema.js"
import { SubagentDepth } from "../../session/subagent-depth.js"
import { SubagentJob } from "../../session/subagent-job.js"

const VERIFIER = Agent.ID.make("hunt-verifier")

const WRITE_DESCRIPTION = [
  "Record a bug finding or update an existing one. Findings belong to this session and the user sees them as a live list.",
  "Identify a finding by its location and title: calling again with the same file, line, and title updates that finding instead of creating a duplicate.",
  "Call it early and often as you investigate, not only once at the end.",
  "A new finding is always `suspected`. To confirm or dismiss it, call findingevidence with what you reproduced, then findingverify so an independent verifier can check it. Only the verifier can set confirmed or dismissed.",
  "Name the location as a file and line and explain in one or two sentences how it fails.",
].join("\n")

const READ_DESCRIPTION = [
  "Read the findings recorded in this session. The user sees them as a live list.",
  "Call it to recall the current list, or pass an id to read one finding with its evidence and verification.",
].join("\n")

const EVIDENCE_DESCRIPTION = [
  "Add evidence to a finding: what you observed, the command or test that produced it, and what it means.",
  "Evidence does not confirm a finding by itself. Call findingverify to have an independent verifier check the reproduction.",
].join("\n")

const VERIFY_DESCRIPTION = [
  "Request independent verification of a finding, or record the verified result.",
  "When any agent except the verifier calls this, it spawns the hunt-verifier subagent in the background with only the finding id and returns its session id. You will receive a <background-result kind=\"subagent\"> message when it finishes.",
  "Only the hunt-verifier agent records a result, by calling this again with a verdict. A finding becomes confirmed or dismissed only through that independent verification.",
].join("\n")

export const WriteInput = Schema.Struct({
  title: Schema.String.annotate({ description: "Short summary of the defect." }),
  severity: Finding.Severity,
  file: Schema.String.annotate({ description: "Path to the file, such as packages/core/src/foo.ts." }),
  line: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThan(0))).annotate({
    description: "Line number where the defect lives.",
  }),
  detail: Schema.optionalKey(Schema.String).annotate({ description: "One or two sentences on how it fails." }),
})

export const WriteOutput = Schema.Struct({ finding: Finding.Info })

export const ReadInput = Schema.Struct({
  id: Schema.optionalKey(Schema.String).annotate({ description: "Read only this finding, by the id findingwrite returned." }),
})

export const ReadOutput = Schema.Struct({ findings: Schema.Array(Finding.Info) })

export const EvidenceInput = Schema.Struct({
  id: Schema.String.annotate({ description: "The id of the finding, as returned by findingwrite." }),
  note: Schema.String.annotate({
    description: "What you observed, the command or test that produced it, and what it means.",
  }),
})

export const EvidenceOutput = Schema.Struct({ finding: Finding.Info })

export const VerifyInput = Schema.Struct({
  id: Schema.String.annotate({ description: "The id of the finding to verify." }),
  verdict: Schema.optionalKey(Finding.Verdict).annotate({
    description: "Only the hunt-verifier sets this after independently reproducing or ruling out the finding.",
  }),
  note: Schema.optionalKey(Schema.String).annotate({
    description: "Only the hunt-verifier sets this: what it reproduced or ruled out.",
  }),
})

export const VerifyOutput = Schema.Struct({
  kind: Schema.Literals(["spawned", "recorded"]),
  finding: Schema.optionalKey(Finding.Info),
  sessionID: Schema.optionalKey(SessionSchema.ID),
})

const CAP = 4_000

const formatLocation = (location: Finding.Info["location"]) =>
  location.line === undefined ? location.file : `${location.file}:${location.line}`

const renderFinding = (finding: Finding.Info) =>
  [
    `[${finding.severity}] ${finding.status} ${finding.id} — ${finding.title} (${formatLocation(finding.location)})`,
    ...(finding.detail === undefined ? [] : [`  ${finding.detail}`]),
    `  ${finding.evidence.length} evidence, ${finding.verification.length} verification`,
  ].join("\n")

const truncate = (text: string) => (text.length <= CAP ? text : `${text.slice(0, CAP)}\n…truncated`)

const renderList = (findings: readonly Finding.Info[]) =>
  truncate(findings.length === 0 ? "No findings recorded." : findings.map(renderFinding).join("\n"))

export const summarize = (findings: readonly Finding.Info[]) => {
  const count = (status: Finding.Status) => findings.filter((finding) => finding.status === status).length
  const confirmed = count("confirmed")
  const high = findings.filter(
    (finding) => finding.status === "confirmed" && (finding.severity === "critical" || finding.severity === "high"),
  ).length
  if (findings.length === 0) return "No findings recorded."
  return [
    `${confirmed} confirmed${high ? ` (${high} high)` : ""}`,
    ...(["suspected", "dismissed"] as const).flatMap((status) => (count(status) ? [`${count(status)} ${status}`] : [])),
  ].join(", ")
}

export const Plugin = {
  id: "opencode.tool.finding",
  effect: Effect.fn("FindingTool.Plugin")(function* (ctx: Context) {
    const permission = yield* Permission.Service
    const findings = yield* Finding.Service
    const location = yield* Location.Service
    const sessions = yield* Session.Service
    const agents = yield* Agent.Service
    const config = yield* Config.Service
    const subagents = yield* SubagentJob.Service

    const projectID = location.project.id

    const assert = (action: string, context: Parameters<typeof Permission.invocation>[0]) =>
      permission
        .assert({ action, resources: ["*"], save: ["*"], ...Permission.invocation(context) })
        .pipe(Effect.mapError((error) => new ToolFailure({ message: `Unable to ${action}`, error })))

    yield* ctx.tool
      .transform((editor) => {
        editor.add({
          name: "findingwrite",
          options: { codemode: false },
          description: WRITE_DESCRIPTION,
          input: WriteInput,
          output: WriteOutput,
          execute: (input, context) =>
            assert("findingwrite", context).pipe(
              Effect.andThen(
                findings.upsert(projectID, context.sessionID, {
                  title: input.title,
                  severity: input.severity,
                  location: { file: input.file, ...(input.line === undefined ? {} : { line: input.line }) },
                  ...(input.detail === undefined ? {} : { detail: input.detail }),
                }),
              ),
              Effect.mapError((error) =>
                error instanceof ToolFailure ? error : new ToolFailure({ message: "Unable to record finding", error }),
              ),
              Effect.map((finding) => ({
                output: { finding },
                content: truncate(`${renderFinding(finding)}\n${summarize([finding])}`),
                metadata: { finding },
              })),
            ),
        })

        editor.add({
          name: "findingread",
          options: { codemode: false },
          description: READ_DESCRIPTION,
          input: ReadInput,
          output: ReadOutput,
          execute: (input, context) =>
            assert("findingread", context).pipe(
              Effect.andThen(
                input.id === undefined
                  ? findings.list(projectID, context.sessionID)
                  : findings.get(projectID, input.id).pipe(Effect.map((finding) => (finding ? [finding] : []))),
              ),
              Effect.mapError((error) => new ToolFailure({ message: "Unable to read findings", error })),
              Effect.map((list) => ({
                output: { findings: list },
                content: renderList(list),
                metadata: { findings: list },
              })),
            ),
        })

        editor.add({
          name: "findingevidence",
          options: { codemode: false },
          description: EVIDENCE_DESCRIPTION,
          input: EvidenceInput,
          output: EvidenceOutput,
          execute: (input, context) =>
            assert("findingevidence", context).pipe(
              Effect.andThen(findings.addEvidence(projectID, input.id, input.note)),
              Effect.mapError((error) =>
                error instanceof ToolFailure
                  ? error
                  : new ToolFailure({ message: `Unable to add evidence to ${input.id}`, error }),
              ),
              Effect.map((finding) => ({
                output: { finding },
                content: truncate(
                  `${renderFinding(finding)}\nCall findingverify so an independent verifier can check it.`,
                ),
                metadata: { finding },
              })),
            ),
        })

        editor.add({
          name: "findingverify",
          options: { codemode: false },
          description: VERIFY_DESCRIPTION,
          input: VerifyInput,
          output: VerifyOutput,
          execute: (input, context) =>
            Effect.gen(function* () {
              yield* assert("findingverify", context)
              if (context.agent === VERIFIER) {
                if (input.verdict === undefined)
                  return yield* new ToolFailure({
                    message: "The hunt-verifier must pass verdict: confirmed or dismissed.",
                  })
                const finding = yield* findings.setVerification(projectID, input.id, input.verdict, input.note).pipe(
                  Effect.mapError(
                    (error) => new ToolFailure({ message: `Unable to record verification for ${input.id}`, error }),
                  ),
                )
                return {
                  output: { kind: "recorded" as const, finding },
                  content: `Recorded ${input.verdict} for ${finding.id}: ${finding.title}`,
                  metadata: { finding },
                }
              }

              const target = yield* findings.get(projectID, input.id)
              if (target === undefined)
                return yield* new ToolFailure({ message: `Unknown finding: ${input.id}. Call findingread to see ids.` })

              const parent = yield* sessions
                .get(context.sessionID)
                .pipe(Effect.mapError((error) => new ToolFailure({ message: "Parent session not found", error })))
              const limit = yield* SubagentDepth.reached(parent, sessions, config).pipe(
                Effect.mapError((error) => new ToolFailure({ message: "Parent session not found", error })),
              )
              if (limit !== undefined)
                return yield* new ToolFailure({
                  message: `Subagent depth limit reached (${limit}). Increase "experimental.subagent_depth" to allow nested subagents.`,
                })
              const agent = yield* agents.resolve(VERIFIER)
              if (agent === undefined) return yield* new ToolFailure({ message: `Unknown agent: ${VERIFIER}` })

              const child = yield* sessions
                .create({
                  parentID: context.sessionID,
                  title: `Verify ${input.id}`,
                  agent: VERIFIER,
                  model: parent.model,
                })
                .pipe(Effect.mapError((error) => new ToolFailure({ message: "Failed to create verifier", error })))
              yield* context.progress({ sessionID: child.id, status: "running" })
              // Independence: the verifier receives only the finding id, then reads the finding itself.
              yield* sessions
                .prompt({ sessionID: child.id, text: input.id, resume: false })
                .pipe(Effect.mapError((error) => new ToolFailure({ message: "Failed to prompt verifier", error })))
              yield* subagents.start({
                kind: "subagent",
                parentSessionID: context.sessionID,
                childSessionID: child.id,
                agent: agent.name,
                description: `Verify ${input.id}`,
              })
              return {
                output: { kind: "spawned" as const, sessionID: child.id },
                content: [
                  `Spawned the hunt-verifier to independently check ${input.id} (sessionID: ${child.id}).`,
                  'It runs in the background. You will receive a <background-result kind="subagent"> message when it goes idle.',
                  `status: ${target.status}`,
                ].join("\n"),
                metadata: { sessionID: child.id },
              }
            }),
        })
      })
      .pipe(Effect.orDie)
  }),
}
