import { describe, expect, test } from "bun:test"
import { findingMarker, formatFindingLocation, isFindingInfo } from "../../src/util/finding"

describe("util.finding", () => {
  test("marks findings by severity", () => {
    expect(findingMarker("critical")).toBe("[C]")
    expect(findingMarker("high")).toBe("[H]")
    expect(findingMarker("medium")).toBe("[M]")
    expect(findingMarker("low")).toBe("[L]")
    expect(findingMarker("info")).toBe("[i]")
  })

  test("formats a location with its optional line", () => {
    expect(formatFindingLocation({ file: "a.ts" })).toBe("a.ts")
    expect(formatFindingLocation({ file: "a.ts", line: 10 })).toBe("a.ts:10")
  })

  test("narrows a finding from tool metadata", () => {
    const finding = {
      id: "fnd_1",
      sessionID: "ses_1",
      title: "Off-by-one",
      severity: "high",
      status: "suspected",
      location: { file: "a.ts", line: 10 },
      evidence: [],
      verification: [],
      time: { created: 0, updated: 0 },
    }
    expect(isFindingInfo(finding)).toBe(true)
    expect(isFindingInfo(undefined)).toBe(false)
    expect(isFindingInfo("nope")).toBe(false)
    expect(isFindingInfo({})).toBe(false)
    expect(isFindingInfo({ ...finding, location: { line: 10 } })).toBe(false)
    expect(isFindingInfo({ ...finding, evidence: undefined })).toBe(false)
  })
})
