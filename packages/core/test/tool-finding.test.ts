import { describe, expect, test } from "bun:test"
import { DateTime, Schema } from "effect"
import { Finding } from "@opencode/core/finding"
import { FindingTool } from "@opencode/core/tool/plugin/finding"

const decodeWrite = Schema.decodeUnknownSync(FindingTool.WriteInput)
const decodeRead = Schema.decodeUnknownSync(FindingTool.ReadInput)
const decodeEvidence = Schema.decodeUnknownSync(FindingTool.EvidenceInput)
const decodeVerify = Schema.decodeUnknownSync(FindingTool.VerifyInput)

describe("FindingTool input schemas", () => {
  test("findingwrite takes a title, severity, and file location", () => {
    expect(
      decodeWrite({
        title: "Off-by-one in eviction",
        severity: "high",
        file: "packages/core/src/a.ts",
        line: 10,
        detail: "The loop drops the last entry.",
      }),
    ).toEqual({
      title: "Off-by-one in eviction",
      severity: "high",
      file: "packages/core/src/a.ts",
      line: 10,
      detail: "The loop drops the last entry.",
    })
    expect(() => decodeWrite({ title: "x", severity: "bogus", file: "a.ts" })).toThrow()
  })

  test("findingread optionally narrows to one id", () => {
    expect(decodeRead({})).toEqual({})
    expect(decodeRead({ id: "fnd_1" })).toEqual({ id: "fnd_1" })
  })

  test("findingevidence requires an id and note", () => {
    expect(decodeEvidence({ id: "fnd_1", note: "Reproduced with bun test." })).toEqual({
      id: "fnd_1",
      note: "Reproduced with bun test.",
    })
  })

  test("findingverify accepts an id alone or a verifier verdict", () => {
    expect(decodeVerify({ id: "fnd_1" })).toEqual({ id: "fnd_1" })
    expect(decodeVerify({ id: "fnd_1", verdict: "confirmed", note: "Reproduced on main." })).toEqual({
      id: "fnd_1",
      verdict: "confirmed",
      note: "Reproduced on main.",
    })
  })
})

describe("FindingTool.summarize", () => {
  const finding = (status: "confirmed" | "suspected" | "dismissed", severity: "critical" | "low" | "info") => ({
    id: Finding.ID.make("fnd_" + status + severity),
    sessionID: "ses_tool_finding",
    title: "x",
    severity,
    status,
    location: { file: "a.ts" },
    evidence: [],
    verification: [],
    time: { created: DateTime.makeUnsafe(0), updated: DateTime.makeUnsafe(0) },
  })

  test("summarizes the counts by status and high severities", () => {
    expect(FindingTool.summarize([])).toBe("No findings recorded.")
    expect(FindingTool.summarize([finding("dismissed", "low")])).toBe("0 confirmed, 1 dismissed")
    expect(FindingTool.summarize([finding("confirmed", "critical"), finding("suspected", "info")])).toBe(
      "1 confirmed (1 high), 1 suspected",
    )
  })
})
