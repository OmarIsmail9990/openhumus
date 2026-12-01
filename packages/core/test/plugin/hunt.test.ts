import { describe, expect } from "bun:test"
import { Effect, Option, Types } from "effect"
import { Agent } from "@opencode/core/agent"
import { Environment } from "@opencode/core/environment/index"
import { HuntPlugin } from "@opencode/core/plugin/hunt"
import { Permission } from "@opencode/core/permission"
import { Global } from "@opencode/util/global"
import path from "path"
import { it } from "../lib/effect"
import { host } from "./host"

const build = Agent.ID.make("build")
const plan = Agent.ID.make("plan")
const home = "/home/hunt-test"
const huntDirectory = path.join(home, ".opencode", "hunt")

const makeAgent = (id: Agent.ID): Types.DeepMutable<Agent.Info> => {
  const defaults = Agent.Info.default(id)
  return { ...defaults, permissions: [...defaults.permissions] }
}

/** Runs the hunt plugin against stubbed domains, capturing the agents it registers. */
const run = Effect.fnUntraced(function* () {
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
        hook: () => Effect.succeed({ dispose: Effect.void }),
      },
    }),
  ).pipe(
    Effect.provideService(Global.Service, Global.Service.of({ ...Global.make(), home })),
    Effect.provideService(Environment.Service, Environment.make(Environment.localID, driver)),
  )
  return { agents, files: Environment.makeFiles(driver) }
})

const requireAgent = (agents: Map<string, Types.DeepMutable<Agent.Info>>, id: string) => {
  const agent = agents.get(id)
  if (!agent) throw new Error("expected the " + id + " agent")
  return agent
}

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
      expect(instructions.selected).toContain("proof-of-concept")
      expect(instructions.selected).not.toContain("read-only")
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
  it.effect("allows edits anywhere", () =>
    Effect.gen(function* () {
      const { agents } = yield* run()
      const agent = requireAgent(agents, "hunt")
      expect(Permission.evaluate("edit", "/workspace/source.ts", agent.permissions).effect).toBe("allow")
      expect(Permission.evaluate("edit", "source.ts", agent.permissions).effect).toBe("allow")
      expect(Permission.evaluate("edit", path.join(huntDirectory, "notes.md"), agent.permissions).effect).toBe("allow")
    }),
  )

  it.effect("restricts the finding tools and the verifier to Hunt", () =>
    Effect.gen(function* () {
      const { agents } = yield* run()
      const hunt = requireAgent(agents, "hunt")
      for (const action of ["findingwrite", "findingread", "findingevidence", "findingverify"]) {
        expect(Permission.isActionDenied(action, hunt.permissions)).toBe(false)
        expect(Permission.isActionDenied(action, requireAgent(agents, "build").permissions)).toBe(true)
        expect(Permission.isActionDenied(action, requireAgent(agents, "plan").permissions)).toBe(true)
      }
      // Hunt reaches the verifier through findingverify, never as a generic subagent.
      expect(Permission.evaluate("subagent", "hunt-verifier", hunt.permissions).effect).toBe("deny")
      expect(Permission.evaluate("subagent", "hunt-verifier", requireAgent(agents, "build").permissions).effect).toBe(
        "deny",
      )
      expect(Permission.evaluate("subagent", "hunt-verifier", requireAgent(agents, "plan").permissions).effect).toBe(
        "deny",
      )
      // Other subagents stay available to Hunt.
      expect(Permission.evaluate("subagent", "explore", hunt.permissions).effect).toBe("allow")
    }),
  )
})
