import fs from "fs/promises"
import path from "path"
import { describe, expect } from "bun:test"
import { Cause, DateTime, Effect, Exit } from "effect"
import { Agent } from "@opencode/core/agent"
import { Bus } from "@opencode/core/bus"
import { Command } from "@opencode/core/command"
import { AppNodeBuilder } from "@opencode/core/effect/app-node-builder"
import { Location } from "@opencode/core/location"
import { SkillCommandsPlugin } from "@opencode/core/plugin/skill-commands"
import { Project } from "@opencode/core/project"
import { AbsolutePath } from "@opencode/core/schema"
import { Session } from "@opencode/core/session"
import { Money } from "@opencode/schema/money"
import { SessionInbox } from "@opencode/schema/session-inbox"
import { SessionMessage } from "@opencode/schema/session-message"
import { FSUtil } from "@opencode/util/fs-util"
import { LayerNode } from "@opencode/util/effect/layer-node"
import { location, tempLocationLayer } from "../fixture/location"
import { tmpdir } from "../fixture/tmpdir"
import { testEffect } from "../lib/effect"
import { host } from "./host"

const it = testEffect(
  AppNodeBuilder.build(LayerNode.group([Command.node, Bus.node, FSUtil.node]), [
    Location.node.replace(tempLocationLayer),
  ]),
)

const sessionID = Session.ID.make("ses_test")
const session = Session.Info.make({
  id: sessionID,
  projectID: Project.ID.global,
  agent: Agent.ID.make("build"),
  cost: Money.USD.zero,
  tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
  time: { created: DateTime.makeUnsafe(0), updated: DateTime.makeUnsafe(0) },
  location: Location.Ref.make({ directory: AbsolutePath.make("/workspace") }),
})

const write = async (root: string, relative: string, body: string) => {
  const target = path.join(root, relative)
  await fs.mkdir(path.dirname(target), { recursive: true })
  await fs.writeFile(target, body)
}

const skill = (body: string, metadata?: string) => `---\n${body}${metadata ? `\nmetadata:\n${metadata}` : ""}\n---\n# skill`

const invocation = (text: string) => ({ sessionID, prompt: { text }, delivery: "steer" as const })

describe("SkillCommandsPlugin.Plugin", () => {
  it.live("registers the skill commands and routes each to its skills", () =>
    Effect.acquireDisposable(Effect.promise(() => tmpdir())).pipe(
      Effect.flatMap((tmp) =>
        Effect.gen(function* () {
          const directory = AbsolutePath.make(tmp.path)
          yield* Effect.promise(async () => {
            await write(tmp.path, ".opencode/skills/recon/SKILL.md", skill("name: Recon\ndescription: Recon the target"))
            await write(tmp.path, ".opencode/skills/scan/deep.md", skill("name: Deep\ndescription: Scan deeply"))
            await write(
              tmp.path,
              ".opencode/skills/misc/SKILL.md",
              skill("name: Misc\ndescription: Report misc", "  humus/commands: report"),
            )
          })

          const command = yield* Command.Service
          const prompts: { text: string }[] = []
          const switched: Agent.ID[] = []
          yield* SkillCommandsPlugin.Plugin.effect(
            host({
              command: {
                list: () => Effect.die("unused command.list"),
                transform: command.transform,
                reload: command.reload,
              },
              session: {
                get: () => Effect.succeed(session),
                switchAgent: (input) =>
                  Effect.sync(() => {
                    switched.push(input.agent)
                  }),
                prompt: (input) =>
                  Effect.sync(() => {
                    prompts.push({ text: input.text })
                    return SessionInbox.User.make({
                      id: SessionMessage.ID.make("msg_test"),
                      sessionID: input.sessionID,
                      time: { created: DateTime.makeUnsafe(0) },
                      type: "user",
                      payload: { text: input.text },
                      delivery: input.delivery ?? "steer",
                    })
                  }),
              },
            }),
          ).pipe(
            Effect.provideService(
              Location.Service,
              Location.Service.of(location({ directory }, { projectDirectory: directory })),
            ),
          )

          expect((yield* command.list()).map((item) => item.name).toSorted()).toEqual(["recon", "report", "scan"])

          yield* command.execute({ name: "recon", invocation: invocation("the parser") })
          yield* command.execute({ name: "scan", invocation: invocation("") })
          yield* command.execute({ name: "report", invocation: invocation("the batch") })

          // Recon only names the recon group, not the skill that opted into report.
          expect(prompts[0]?.text).toContain("- recon — Recon the target")
          expect(prompts[0]?.text).not.toContain("misc")
          expect(prompts[0]?.text).toContain("the parser")
          // A loose `.md` under the group folder joins through the first id segment.
          expect(prompts[1]?.text).toContain("- scan/deep — Scan deeply")
          // The frontmatter override joins a skill that is not in the report folder.
          expect(prompts[2]?.text).toContain("- misc — Report misc")
          expect(prompts[2]?.text).toContain("the batch")
          // Every workflow command runs under Hunt.
          expect(switched).toEqual([Agent.ID.make("hunt"), Agent.ID.make("hunt"), Agent.ID.make("hunt")])
        }),
      ),
    ),
  )

  it.live("fails with the resolved paths when a command has no skills", () =>
    Effect.acquireDisposable(Effect.promise(() => tmpdir())).pipe(
      Effect.flatMap((tmp) =>
        Effect.gen(function* () {
          const directory = AbsolutePath.make(tmp.path)
          const command = yield* Command.Service
          yield* SkillCommandsPlugin.Plugin.effect(
            host({
              command: {
                list: () => Effect.die("unused command.list"),
                transform: command.transform,
                reload: command.reload,
              },
              session: {
                get: () => Effect.succeed(session),
                switchAgent: () => Effect.die("unused session.switchAgent"),
                prompt: () => Effect.die("unused session.prompt"),
              },
            }),
          ).pipe(
            Effect.provideService(
              Location.Service,
              Location.Service.of(location({ directory }, { projectDirectory: directory })),
            ),
          )

          const failed = yield* command.execute({ name: "scan", invocation: invocation("") }).pipe(Effect.exit)
          expect(Exit.isFailure(failed)).toBe(true)
          if (Exit.isFailure(failed)) {
            const message = String(Cause.squash(failed.cause))
            expect(message).toContain(path.join(tmp.path, ".opencode", "skills", "scan", "SKILL.md"))
            expect(message).toContain(path.join(tmp.path, "skills", "scan", "SKILL.md"))
          }
        }),
      ),
    ),
  )
})
