import { describe, expect } from "bun:test"
import { ToolFailure } from "@opencode/ai/effect"
import { Effect, Option, Types } from "effect"
import type { ToolHooks } from "@opencode/plugin/effect/tool"
import { Agent } from "@opencode/core/agent"
import { Environment } from "@opencode/core/environment/index"
import { HuntPlugin } from "@opencode/core/plugin/hunt"
import { Permission } from "@opencode/core/permission"
import { Session } from "@opencode/core/session"
import { SessionMessage } from "@opencode/core/session/message"
import { Tool } from "@opencode/schema/tool"
import { Global } from "@opencode/util/global"
import path from "path"
import { it } from "../lib/effect"
import { host } from "./host"

const sessionID = Session.ID.make("ses_hunt_test")
const hunt = Agent.ID.make("hunt")
const build = Agent.defaultID
const plan = Agent.ID.make("plan")
const home = "/home/hunt-test"
const huntDirectory = path.join(home, ".opencode", "hunt")

const makeAgent = (id: Agent.ID): Types.DeepMutable<Agent.Info> => {
  const defaults = Agent.Info.default(id)
  return { ...defaults, permissions: [...defaults.permissions] }
}

/** Runs the hunt plugin against stubbed domains, capturing the agents and the tool hook. */
const run = Effect.fnUntraced(function* () {
  let toolHook: ((input: ToolHooks["execute.after"]) => Effect.Effect<void>) | undefined
  const agents = new Map<string, Types.DeepMutable<Agent.Info>>([
    [build, makeAgent(build)],
    [plan, makeAgent(plan)],
  ])
  const driver = Environment.makeMemoryDriver()
  yield* HuntPlugin.Plugin.effect(
    host({
      agent: {
        get: () => Effect.die("unused agent.get"),
        list: () => Effect.die("unused agent.list"),
        reload: () => Effect.die("unused agent.reload"),
        transform: (callback) => {
          callback({
            list: () => Array.from(agents.values()),
            get: (id) => agents.get(id),
            default: () => {},
            update: (id, update) => {
              const current = agents.get(id) ?? makeAgent(Agent.ID.make(id))
              if (!agents.has(id)) agents.set(id, current)
              update(current)
            },
            remove: () => {},
          })
          return Effect.succeed({ dispose: Effect.void })
        },
      },
      tool: {
        transform: () => Effect.die("unused tool.transform"),
        reload: () => Effect.die("unused tool.reload"),
        list: () => Effect.die("unused tool.list"),
        hook: (name, callback) => {
          if (name === "execute.after") {
            // Hook names and callbacks are correlated, but TypeScript does not narrow this generic registration API.
            // oxlint-disable-next-line typescript-eslint/no-unsafe-type-assertion
            toolHook = callback as unknown as (input: ToolHooks["execute.after"]) => Effect.Effect<void>
          }
          return Effect.succeed({ dispose: Effect.void })
        },
      },
    }),
  ).pipe(
    Effect.provideService(Global.Service, Global.Service.of({ ...Global.make(), home })),
    Effect.provideService(Environment.Service, Environment.make(Environment.localID, driver)),
  )
  if (!toolHook) return yield* Effect.die("hunt plugin did not register a tool hook")
  return { toolHook, agents, files: Environment.makeFiles(driver) }
})

const requireAgent = (agents: Map<string, Types.DeepMutable<Agent.Info>>, id: string) => {
  const agent = agents.get(id)
  if (!agent) throw new Error("expected the " + id + " agent")
  return agent
}

type ToolErrorEvent = Extract<ToolHooks["execute.after"], { readonly status: "error" }>

const toolError = (agent: Agent.ID, tool: "edit" | "write" | "patch", error: Tool.Error): ToolErrorEvent => ({
  tool,
  codemode: false,
  input: {},
  sessionID,
  agent,
  messageID: SessionMessage.ID.make("msg_hunt_tool"),
  id: Tool.CallID.make("call_hunt_tool"),
  status: "error",
  error,
})

describe("hunt plugin agent", () => {
  it.effect("registers Hunt as a primary agent with its own instructions", () =>
    Effect.gen(function* () {
      const { agents } = yield* run()
      const agent = requireAgent(agents, "hunt")
      expect(String(agent.name)).toBe("Hunt")
      expect(agent.mode).toBe("primary")
      expect(agent.color).toBe("#E0632E")
      const instructions = agent.instructions
      if (typeof instructions !== "object") return yield* Effect.die("expected selected and unselected instructions")
      expect(instructions.selected).toContain("You are in Hunt mode")
      expect(instructions.selected).toContain(huntDirectory)
      expect(instructions.selected).toContain("switch to Build")
      expect(instructions.unselected).toContain("You are no longer in Hunt mode")
    }),
  )

  it.effect("does not create the Hunt directory during activation", () =>
    Effect.gen(function* () {
      const { files } = yield* run()
      expect(Option.isNone(yield* files.stat(huntDirectory).pipe(Effect.option))).toBe(true)
    }),
  )
})

describe("hunt plugin permissions", () => {
  it.effect("allows edits only inside the Hunt directory", () =>
    Effect.gen(function* () {
      const { agents } = yield* run()
      const agent = requireAgent(agents, "hunt")
      expect(Permission.evaluate("edit", path.join(huntDirectory, "notes.md"), agent.permissions).effect).toBe("allow")
      expect(Permission.evaluate("edit", "/workspace/source.ts", agent.permissions).effect).toBe("deny")
      expect(Permission.evaluate("edit", "source.ts", agent.permissions).effect).toBe("deny")
    }),
  )

  it.effect("restricts findingwrite to Hunt", () =>
    Effect.gen(function* () {
      const { agents } = yield* run()
      expect(Permission.evaluate("findingwrite", "*", requireAgent(agents, "hunt").permissions).effect).toBe("allow")
      expect(Permission.isActionDenied("findingwrite", requireAgent(agents, "hunt").permissions)).toBe(false)
      expect(Permission.isActionDenied("findingwrite", requireAgent(agents, "build").permissions)).toBe(true)
      expect(Permission.isActionDenied("findingwrite", requireAgent(agents, "plan").permissions)).toBe(true)
    }),
  )
})

describe("hunt plugin mutations", () => {
  it.effect("rewrites blocked mutation failures for Hunt", () =>
    Effect.gen(function* () {
      const { toolHook } = yield* run()
      for (const tool of ["edit", "write", "patch"] as const) {
        const event = toolError(
          hunt,
          tool,
          new ToolFailure({
            message: "Unable to modify file",
            error: new Permission.BlockedError({ rules: [], permission: "edit", resources: ["source.ts"] }),
          }),
        )
        yield* toolHook(event)
        expect(event.error.message).toContain("Hunt mode is read-only")
        expect(event.error.message).toContain("switch to Build")
      }
    }),
  )

  it.effect("ignores mutations made by other agents", () =>
    Effect.gen(function* () {
      const { toolHook } = yield* run()
      const event = toolError(
        build,
        "edit",
        new ToolFailure({
          message: "Unable to modify file",
          error: new Permission.BlockedError({ rules: [], permission: "edit", resources: ["source.ts"] }),
        }),
      )
      const original = event.error
      yield* toolHook(event)
      expect(event.error).toBe(original)
    }),
  )

  it.effect("preserves mutation failures unrelated to permissions", () =>
    Effect.gen(function* () {
      const { toolHook } = yield* run()
      const event = toolError(hunt, "edit", new ToolFailure({ message: "oldString was not found" }))
      const original = event.error
      yield* toolHook(event)
      expect(event.error).toBe(original)
    }),
  )
})
