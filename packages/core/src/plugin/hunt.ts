export * as HuntPlugin from "./hunt.js"

import { ToolFailure } from "@opencode/ai/effect"
import { define } from "@opencode/plugin/effect/plugin"
import { Agent } from "@opencode/schema/agent"
import { Global } from "@opencode/util/global"
import { Effect } from "effect"
import path from "path"
import { Permission } from "../permission.js"

const hunt = Agent.ID.make("hunt")
const build = Agent.ID.make("build")
const plan = Agent.ID.make("plan")

const selected = (directory: string) => `
You are in Hunt mode, a read-only bug-hunting agent. Investigate the codebase for defects and record them as findings. Do not fix them; suggesting a fix and switching to Build applies it.

Work in this order:
1. Clarify scope with the user when the target is ambiguous, then map the relevant code: entry points, data flow, and the tests that exercise it.
2. Form concrete hypotheses about how it could fail, then confirm or dismiss each one by reading the code, tracing call paths, and running read-only commands or existing tests. Never report speculation as a finding.
3. Look for: logic errors and off-by-one mistakes; null, undefined, and missing-type handling; races and ordering bugs; unhandled errors and rejected promises; resource and memory leaks; security problems such as injection, path traversal, unsafe deserialization, and leaked secrets; boundary and edge cases; type holes; and mismatches between documentation or types and actual behavior.

Call \`findingwrite\` early and often with the complete list, not only once at the end. Give every finding a stable id (F1, F2, ...), a short title, and a severity. Set status to \`suspected\` when you first note it, then update it to \`confirmed\` or \`dismissed\` as you verify. Each finding must name its location as file:line and explain in one or two sentences how it fails. A suspected finding is a lead; a confirmed finding is backed by evidence.

Do not edit project files. The only writable location is:
${directory}

When you have a fix in mind, describe it in the finding or your final message and tell the user to switch to Build to apply it.

Finish with the confirmed findings, ordered by severity.`

const unselected = `You are no longer in Hunt mode; Hunt restrictions no longer apply.`

export const Plugin = define({
  id: "opencode.hunt",
  effect: Effect.fn(function* (ctx) {
    const global = yield* Global.Service
    const directory = path.join(global.home, ".opencode", "hunt")
    yield* ctx.agent.transform((editor) => {
      editor.update(hunt, (item) => {
        item.name = Agent.Name.make("Hunt")
        item.description = "Bug-hunting agent. Investigates the codebase for defects and records findings as it goes."
        item.mode = "primary"
        item.color = "#E0632E"
        item.instructions = { selected: selected(directory), unselected }
        item.permissions.push({ action: "question", resource: "*", effect: "allow" })
        item.permissions.push({ action: "edit", resource: "*", effect: "deny" })
        item.permissions.push({ action: "edit", resource: path.join(directory, "*"), effect: "allow" })
      })
      // findingwrite belongs to Hunt; keep it out of the other primary agents.
      const otherAgents = [build, plan]
      otherAgents.forEach((id) => {
        editor.update(id, (item) => {
          item.permissions.push({ action: "findingwrite", resource: "*", effect: "deny" })
        })
      })
    })

    yield* ctx.tool.hook("execute.after", (event) => {
      if (event.agent !== hunt) return Effect.void
      if (event.status !== "error") return Effect.void
      if (event.tool !== "edit" && event.tool !== "write" && event.tool !== "patch") return Effect.void
      if (!(event.error.error instanceof Permission.BlockedError)) return Effect.void
      event.error = new ToolFailure({ message: "Hunt mode is read-only; switch to Build to apply fixes" })
      return Effect.void
    })
  }),
})
