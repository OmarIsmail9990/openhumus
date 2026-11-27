import type {
  SessionMessageAssistantTool,
  SessionMessageInfo,
  SessionMessageToolStateCompleted,
} from "@opencode/client"
import { isRecord } from "./record"

export type FindingSeverity = "critical" | "high" | "medium" | "low" | "info"

export type FindingStatus = "suspected" | "confirmed" | "dismissed"

export type Finding = {
  id: string
  title: string
  severity: FindingSeverity
  status: FindingStatus
  location?: string
  detail?: string
}

const severities = new Set<unknown>(["critical", "high", "medium", "low", "info"])
const statuses = new Set<unknown>(["suspected", "confirmed", "dismissed"])

export function parseFindings(value: unknown): Finding[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item, index) => {
    if (!isRecord(item) || typeof item.title !== "string" || !item.title) return []
    const finding: Finding = {
      id: typeof item.id === "string" && item.id ? item.id : `F${index + 1}`,
      title: item.title,
      severity: severities.has(item.severity) ? (item.severity as FindingSeverity) : "info",
      status: statuses.has(item.status) ? (item.status as FindingStatus) : "suspected",
    }
    if (typeof item.location === "string" && item.location) finding.location = item.location
    if (typeof item.detail === "string" && item.detail) finding.detail = item.detail
    return [finding]
  })
}

export function findingMarker(severity: FindingSeverity) {
  if (severity === "critical") return "[C]"
  if (severity === "high") return "[H]"
  if (severity === "medium") return "[M]"
  if (severity === "low") return "[L]"
  return "[i]"
}

/** The current list is the input of the latest completed `findingwrite` call before the revert boundary. */
export function sessionFindings(messages: ReadonlyArray<SessionMessageInfo>, boundary?: string): Finding[] {
  const boundaryIndex = boundary ? messages.findIndex((message) => message.id === boundary) : -1
  const tool = messages
    .slice(0, boundaryIndex === -1 ? messages.length : boundaryIndex)
    .flatMap((message) => (message.type === "assistant" ? message.content : []))
    .findLast(
      (item): item is SessionMessageAssistantTool & { state: SessionMessageToolStateCompleted } =>
        item.type === "tool" && item.name === "findingwrite" && item.state.status === "completed",
    )
  return parseFindings(tool?.state.input.findings)
}
