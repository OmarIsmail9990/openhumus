import type { SessionMessageInfo } from "@opencode/client"
import { describe, expect, test } from "bun:test"
import { findingMarker, parseFindings, sessionFindings } from "../../src/util/finding"

const toolMessage = (id: string, findings: unknown, status: "completed" | "streaming" = "completed") => ({
  id,
  type: "assistant",
  content: [
    {
      type: "tool",
      id: id + "-tool",
      name: "findingwrite",
      state: { status, input: { findings } },
    },
  ],
})

const finding = (id: string, status: string) => ({ id, title: "finding " + id, severity: "high", status })

describe("util.finding", () => {
  test("parses findings defensively", () => {
    expect(parseFindings(undefined)).toEqual([])
    expect(parseFindings("nope")).toEqual([])
    expect(parseFindings([{ title: "" }, {}, { title: "ok" }])).toEqual([
      { id: "F3", title: "ok", severity: "info", status: "suspected" },
    ])
    expect(
      parseFindings([{ id: "F1", title: "x", severity: "bogus", status: "bogus", location: 1, detail: 2 }]),
    ).toEqual([{ id: "F1", title: "x", severity: "info", status: "suspected" }])
    expect(
      parseFindings([
        { title: "y", severity: "critical", status: "confirmed", location: "a.ts:1", detail: "how it fails" },
      ]),
    ).toEqual([
      { id: "F1", title: "y", severity: "critical", status: "confirmed", location: "a.ts:1", detail: "how it fails" },
    ])
  })

  test("marks findings by severity", () => {
    expect(findingMarker("critical")).toBe("[C]")
    expect(findingMarker("high")).toBe("[H]")
    expect(findingMarker("medium")).toBe("[M]")
    expect(findingMarker("low")).toBe("[L]")
    expect(findingMarker("info")).toBe("[i]")
  })
})

describe("sessionFindings", () => {
  test("uses the latest completed findingwrite before the revert boundary", () => {
    const messages = [
      toolMessage("m1", [finding("F1", "suspected")]),
      toolMessage("m2", [finding("F2", "confirmed")]),
      toolMessage("m3", [finding("F3", "confirmed")], "streaming"),
    ] as unknown as SessionMessageInfo[]
    expect(sessionFindings(messages).map((item) => item.id)).toEqual(["F2"])
    expect(sessionFindings(messages, "m2").map((item) => item.id)).toEqual(["F1"])
    expect(sessionFindings(messages, "missing").map((item) => item.id)).toEqual(["F2"])
    expect(sessionFindings([])).toEqual([])
  })

  test("ignores other tools and non-assistant messages", () => {
    const messages = [
      { id: "u1", type: "user", content: [] },
      {
        id: "m1",
        type: "assistant",
        content: [{ type: "tool", id: "t1", name: "todowrite", state: { status: "completed", input: { todos: [] } } }],
      },
    ] as unknown as SessionMessageInfo[]
    expect(sessionFindings(messages)).toEqual([])
  })
})
