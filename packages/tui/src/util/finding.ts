import type { FindingInfo, FindingSeverity, FindingStatus } from "@opencode/client"

export type { FindingInfo, FindingSeverity, FindingStatus }

export const statusOrder: readonly FindingStatus[] = ["confirmed", "suspected", "dismissed"]
export const severityOrder: readonly FindingSeverity[] = ["critical", "high", "medium", "low", "info"]

export function findingMarker(severity: FindingSeverity) {
  if (severity === "critical") return "[C]"
  if (severity === "high") return "[H]"
  if (severity === "medium") return "[M]"
  if (severity === "low") return "[L]"
  return "[i]"
}

export function formatFindingLocation(location: FindingInfo["location"]) {
  return location.line === undefined ? location.file : `${location.file}:${location.line}`
}

/** Narrows a finding from tool metadata, which arrives as an unknown value on the wire. */
export function isFindingInfo(value: unknown): value is FindingInfo {
  if (typeof value !== "object" || value === null) return false
  const finding = value as Partial<FindingInfo>
  return (
    typeof finding.id === "string" &&
    typeof finding.sessionID === "string" &&
    typeof finding.title === "string" &&
    typeof finding.severity === "string" &&
    typeof finding.status === "string" &&
    typeof finding.location === "object" &&
    finding.location !== null &&
    typeof finding.location.file === "string" &&
    Array.isArray(finding.evidence) &&
    Array.isArray(finding.verification)
  )
}
