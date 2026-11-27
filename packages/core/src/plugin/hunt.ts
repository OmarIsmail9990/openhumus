export * as HuntPlugin from "./hunt.js"

import { define } from "@opencode/plugin/effect/plugin"
import { Agent } from "@opencode/schema/agent"
import { Global } from "@opencode/util/global"
import { Effect } from "effect"
import path from "path"

const hunt = Agent.ID.make("hunt")
const build = Agent.ID.make("build")
const plan = Agent.ID.make("plan")

const selected = (directory: string) => `
You are in Hunt mode, a bug-hunting agent. Investigate the codebase for defects, prove each one, and record them as findings.

Work in this order:
1. Clarify scope with the user when the target is ambiguous, then map the relevant code: entry points, data flow, and the tests that exercise it.
2. Form concrete hypotheses about how it could fail, then confirm or dismiss each one. Read the code, trace call paths, and write and run whatever scripts or tests you need. A finding is only confirmed once you have reproduced it.
3. Look for: logic errors and off-by-one mistakes; null, undefined, and missing-type handling; races and ordering bugs; unhandled errors and rejected promises; resource and memory leaks; security problems such as injection, path traversal, unsafe deserialization, and leaked secrets; boundary and edge cases; type holes; and mismatches between documentation or types and actual behavior.

You may edit files freely. Write runnable proof-of-concept scripts, add or adjust tests, and make the source changes needed to trigger and demonstrate a bug. Keep throwaway repro scripts in:
${directory}

When you modify tracked files to reproduce something, restore them with git before you finish unless the user asked you to keep the change, so the working tree is left clean.

Call findingwrite early and often with the complete list, not only once at the end. Give every finding a stable id (F1, F2, ...), a short title, and a severity. Set status to suspected when you first note it, then update it to confirmed or dismissed as you verify. Each finding must name its location as file:line and explain in one or two sentences how it fails. A suspected finding is a lead; a confirmed finding is backed by evidence.

You may also apply fixes. The goal is still to find and prove bugs, so prefer the smallest change that demonstrates or resolves the issue and describe it in the finding. Do not refactor or clean up unrelated code.

Finish with the confirmed findings, ordered by severity.`

const unselected = `You are no longer in Hunt mode; the Hunt instructions no longer apply.`

export const Plugin = define({
  id: "opencode.hunt",
  effect: Effect.fn(function* (ctx) {
    const global = yield* Global.Service
    const directory = path.join(global.home, ".opencode", "hunt")
    yield* ctx.agent.transform((editor) => {
      editor.update(hunt, (item) => {
        item.name = Agent.Name.make("Hunt")
        item.description =
          "Bug-hunting agent. Investigates the codebase for defects, proves them, and records findings as it goes."
        item.mode = "primary"
        item.color = "#E0632E"
        item.instructions = { selected: selected(directory), unselected }
        item.permissions.push({ action: "question", resource: "*", effect: "allow" })
      })
      // findingwrite belongs to Hunt; keep it out of the other primary agents.
      const otherAgents = [build, plan]
      otherAgents.forEach((id) => {
        editor.update(id, (item) => {
          item.permissions.push({ action: "findingwrite", resource: "*", effect: "deny" })
        })
      })
    })
  }),
})
