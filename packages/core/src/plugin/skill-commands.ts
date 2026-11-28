export * as SkillCommandsPlugin from "./skill-commands.js"

import { define } from "@opencode/plugin/effect/plugin"
import { Agent } from "@opencode/schema/agent"
import { FSUtil } from "@opencode/util/fs-util"
import { Effect } from "effect"
import path from "path"
import { SkillFile } from "../config/plugin/skill-file.js"
import { SkillScan } from "../config/plugin/skill-scan.js"
import { Location } from "../location.js"
import RECON from "./skill-command/recon.txt"
import REPORT from "./skill-command/report.txt"
import SCAN from "./skill-command/scan.txt"

// Each command routes to the agent that owns the workflow and to the skills the user wrote for it. The
// prompt names the matched skills and asks the agent to load them before doing anything else.
const commands = [
  {
    name: "recon",
    agent: "hunt",
    template: RECON,
    description: "map a target before deeper work, using your recon skills",
  },
  {
    name: "scan",
    agent: "hunt",
    template: SCAN,
    description: "hunt a target for defects, using your scan skills",
  },
  {
    name: "report",
    agent: "hunt",
    template: REPORT,
    description: "write up findings, using your report skills",
  },
] as const

type Discovered = {
  readonly id: string
  readonly name: string
  readonly description?: string | undefined
  readonly commands: readonly string[]
  readonly path: string
}

export const Plugin = define({
  id: "opencode.skill.commands",
  effect: Effect.fn(function* (ctx) {
    const fs = yield* FSUtil.Service
    const location = yield* Location.Service
    const roots = [".opencode/skills", "skills"].map((item) => path.join(location.project.directory, item))

    // Scanned on every execute, not at plugin load, so editing or adding a skill takes effect without a restart.
    const discover = Effect.fn("SkillCommandsPlugin.discover")(function* () {
      const skills = new Map<string, Discovered>()
      for (const root of roots) {
        for (const filepath of yield* SkillScan.scan(root)) {
          const content = yield* fs.readFileStringSafe(filepath).pipe(Effect.orElseSucceed(() => undefined))
          if (!content) continue
          const parsed = SkillFile.parse(root, filepath, content)
          if (parsed._tag !== "Parsed") continue
          const previous = skills.get(parsed.skill.id)
          if (previous)
            yield* Effect.logWarning("duplicate skill id; the later source wins", {
              id: parsed.skill.id,
              kept: filepath,
              replaced: previous.path,
            })
          skills.set(parsed.skill.id, {
            id: parsed.skill.id,
            name: parsed.skill.name,
            description: parsed.skill.description,
            commands: parsed.commands,
            path: filepath,
          })
        }
      }
      return Array.from(skills.values())
    })

    yield* ctx.command.transform((editor) => {
      for (const command of commands) {
        editor.add({
          name: command.name,
          description: command.description,
          execute: (input) =>
            Effect.gen(function* () {
              const skills = (yield* discover()).filter((skill) => joins(skill, command.name))
              if (skills.length === 0) return yield* Effect.fail(new Error(missing(command.name, roots)))
              const agent = Agent.ID.make(command.agent)
              const session = yield* ctx.session.get({ sessionID: input.sessionID })
              if (session.agent !== agent) yield* ctx.session.switchAgent({ sessionID: input.sessionID, agent })
              yield* ctx.session.prompt({
                ...input.prompt,
                sessionID: input.sessionID,
                text: render(command.template, skills, input.prompt.text),
                delivery: input.delivery,
              })
            }).pipe(Effect.provideService(FSUtil.Service, fs), Effect.asVoid),
        })
      }
    })
  }),
})

// A skill joins a command when it sits under `<command>/` (the first id segment) or opts in through its
// `humus/commands` frontmatter.
const joins = (skill: Discovered, name: string) => skill.commands.includes(name) || skill.id.split("/")[0] === name

function render(template: string, skills: readonly Discovered[], argumentsText: string) {
  return template
    .replaceAll("${skills}", () => index(skills))
    .replaceAll("$ARGUMENTS", () => argumentsText.trim())
    .trim()
}

function index(skills: readonly Discovered[]) {
  return skills.map((skill) => `- ${skill.id} — ${skill.description ?? skill.name}`).join("\n")
}

function missing(name: string, roots: readonly string[]) {
  return [
    `No skills for "/${name}" were found. Add one at either of:`,
    ...roots.map((root) => `  ${path.join(root, name, "SKILL.md")}`),
    `A skill joins "/${name}" when its folder is \`${name}\` under one of those roots, or when its frontmatter sets \`metadata: { humus/commands: ${name} }\`.`,
  ].join("\n")
}
