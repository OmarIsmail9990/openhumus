import { describe, expect } from "bun:test"
import { Effect, Stream } from "effect"
import { TestClock } from "effect/testing"
import { Bus } from "@opencode/core/bus"
import { Finding } from "@opencode/core/finding"
import { KV } from "@opencode/core/kv"
import { LayerNode } from "@opencode/util/effect/layer-node"
import { testEffect } from "./lib/effect"
import { waitUntil } from "./lib/eventually"

const it = testEffect(LayerNode.compile(LayerNode.group([Finding.node, KV.node, Bus.node])))

const projectID = "prj_finding_test"
const sessionID = "ses_finding_test"
const input = {
  title: "Off-by-one in eviction",
  severity: "high" as const,
  location: { file: "packages/core/src/a.ts", line: 10 },
  detail: "The loop drops the last entry.",
}

describe("Finding", () => {
  it.effect("records a new finding as suspected and returns it by id", () =>
    Effect.gen(function* () {
      const finding = yield* Finding.Service
      const recorded = yield* finding.upsert(projectID, sessionID, input)
      expect(recorded.id).toStartWith("fnd_")
      expect(recorded.status).toBe("suspected")
      expect(recorded.title).toBe(input.title)
      expect(recorded.location).toEqual(input.location)
      expect(recorded.detail).toBe(input.detail)
      expect(recorded.evidence).toEqual([])
      expect(recorded.verification).toEqual([])
      expect(yield* finding.get(projectID, recorded.id)).toEqual(recorded)
      expect(yield* finding.list(projectID)).toEqual([recorded])
    }),
  )

  it.effect("dedupes by normalized location and case-insensitive title", () =>
    Effect.gen(function* () {
      const finding = yield* Finding.Service
      const first = yield* finding.upsert(projectID, sessionID, input)
      yield* TestClock.adjust(1_000)
      const second = yield* finding.upsert(projectID, sessionID, {
        ...input,
        title: "  OFF-BY-ONE IN EVICTION ",
        location: { file: "./packages/core/src/a.ts", line: 10 },
        severity: "critical",
      })
      expect(second.id).toBe(first.id)
      expect(second.severity).toBe("critical")
      expect(second.time.updated).not.toEqual(first.time.updated)
      expect(yield* finding.list(projectID)).toHaveLength(1)
    }),
  )

  it.effect("never confirms or dismisses through upsert or evidence", () =>
    Effect.gen(function* () {
      const finding = yield* Finding.Service
      const recorded = yield* finding.upsert(projectID, sessionID, input)
      const withEvidence = yield* finding.addEvidence(projectID, recorded.id, "Reproduced with `bun test`.")
      expect(withEvidence.status).toBe("suspected")
      expect(withEvidence.evidence).toHaveLength(1)
      const edited = yield* finding.upsert(projectID, sessionID, { ...input, detail: "Still failing." })
      expect(edited.status).toBe("suspected")
      expect(edited.evidence).toHaveLength(1)
    }),
  )

  it.effect("confirms and dismisses only through verification, keeping history", () =>
    Effect.gen(function* () {
      const finding = yield* Finding.Service
      const recorded = yield* finding.upsert(projectID, sessionID, input)
      const confirmed = yield* finding.setVerification(projectID, recorded.id, "confirmed", "Reproduced on main.")
      expect(confirmed.status).toBe("confirmed")
      expect(confirmed.verification).toHaveLength(1)
      expect(confirmed.verification[0]).toMatchObject({ verdict: "confirmed", note: "Reproduced on main." })
      yield* TestClock.adjust(1_000)
      const dismissed = yield* finding.setVerification(projectID, recorded.id, "dismissed")
      expect(dismissed.status).toBe("dismissed")
      expect(dismissed.verification).toHaveLength(2)
      expect(dismissed.verification[1]).toMatchObject({ verdict: "dismissed" })
      expect(dismissed.verification[1]).not.toHaveProperty("note")
    }),
  )

  it.effect("reports not found for unknown ids", () =>
    Effect.gen(function* () {
      const finding = yield* Finding.Service
      const evidence = yield* finding.addEvidence(projectID, "fnd_missing", "x").pipe(Effect.flip)
      expect(evidence._tag).toBe("Finding.NotFoundError")
      const verify = yield* finding.setVerification(projectID, "fnd_missing", "confirmed").pipe(Effect.flip)
      expect(verify._tag).toBe("Finding.NotFoundError")
    }),
  )

  it.effect("clears every finding for the project only", () =>
    Effect.gen(function* () {
      const finding = yield* Finding.Service
      yield* finding.upsert(projectID, sessionID, input)
      yield* finding.upsert("prj_other", sessionID, input)
      yield* finding.clear(projectID)
      expect(yield* finding.list(projectID)).toEqual([])
      expect(yield* finding.list("prj_other")).toHaveLength(1)
    }),
  )

  it.effect("keeps findings within the session that recorded them", () =>
    Effect.gen(function* () {
      const finding = yield* Finding.Service
      const recorded = yield* finding.upsert(projectID, sessionID, input)
      const updated = yield* finding.upsert(projectID, sessionID, { ...input, severity: "critical" })
      const other = yield* finding.upsert(projectID, "ses_other", input)
      expect(updated.id).toBe(recorded.id)
      expect(other.id).not.toBe(recorded.id)
      expect(yield* finding.list(projectID, sessionID)).toEqual([updated])
      expect(yield* finding.list(projectID, "ses_other")).toEqual([other])
      expect(yield* finding.list(projectID)).toHaveLength(2)
    }),
  )

  it.effect("clears one session's findings without touching another session", () =>
    Effect.gen(function* () {
      const finding = yield* Finding.Service
      yield* finding.upsert(projectID, sessionID, input)
      yield* finding.upsert(projectID, "ses_other", { ...input, title: "Other" })
      yield* finding.clear(projectID, sessionID)
      expect(yield* finding.list(projectID, sessionID)).toEqual([])
      expect(yield* finding.list(projectID, "ses_other")).toHaveLength(1)
    }),
  )

  it.effect("publishes an update for every change", () =>
    Effect.gen(function* () {
      const finding = yield* Finding.Service
      const bus = yield* Bus.Service
      const updates: Array<{ projectID: string; id?: string }> = []
      yield* bus.subscribe(Finding.Event.Updated).pipe(
        Stream.runForEach((event) => Effect.sync(() => updates.push(event.data))),
        Effect.forkScoped({ startImmediately: true }),
      )
      const recorded = yield* finding.upsert(projectID, sessionID, input)
      yield* finding.addEvidence(projectID, recorded.id, "note")
      yield* finding.setVerification(projectID, recorded.id, "confirmed")
      yield* finding.clear(projectID)
      yield* waitUntil(Effect.sync(() => updates.length === 4))
      expect(updates.map((update) => update.id)).toEqual([recorded.id, recorded.id, recorded.id, undefined])
      expect(updates.every((update) => update.projectID === projectID)).toBe(true)
    }),
  )
})
