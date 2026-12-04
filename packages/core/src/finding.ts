export * as Finding from "./finding.js"

import { Finding as FindingSchema } from "@opencode/schema/finding"
import { makeGlobalNode } from "@opencode/util/effect/app-node"
import { Clock, Context, DateTime, Effect, Layer, Option, Schema } from "effect"
import { Bus } from "./bus.js"
import { KV } from "./kv.js"

export const ID = FindingSchema.ID
export type ID = FindingSchema.ID

export const Severity = FindingSchema.Severity
export type Severity = FindingSchema.Severity

export const Status = FindingSchema.Status
export type Status = FindingSchema.Status

export const Verdict = FindingSchema.Verdict
export type Verdict = FindingSchema.Verdict

export const Location = FindingSchema.Location
export type Location = FindingSchema.Location

export const Evidence = FindingSchema.Evidence
export type Evidence = FindingSchema.Evidence

export const Verification = FindingSchema.Verification
export type Verification = FindingSchema.Verification

export const Info = FindingSchema.Info
export type Info = FindingSchema.Info

export { Event } from "@opencode/schema/finding"

const Prefix = "hunt/findings/"

const decode = Schema.decodeUnknownOption(Schema.Array(FindingSchema.Info))
const encode = Schema.encodeSync(Schema.Array(FindingSchema.Info))

export class NotFoundError extends Schema.TaggedError<NotFoundError>()("Finding.NotFoundError", {
  id: Schema.String,
}) {
  override get message() {
    return `Finding not found: ${this.id}`
  }
}

export interface UpsertInput {
  readonly title: string
  readonly severity: Severity
  readonly location: Location
  readonly detail?: string
}

export interface Interface {
  /** Lists the project's findings, or only one session's findings when `sessionID` is given. */
  readonly list: (projectID: string, sessionID?: string) => Effect.Effect<readonly Info[]>
  readonly get: (projectID: string, id: string) => Effect.Effect<Info | undefined>
  /** Creates a finding in the session or updates the one with the same normalized location and title. Never confirms or dismisses. */
  readonly upsert: (projectID: string, sessionID: string, input: UpsertInput) => Effect.Effect<Info>
  readonly addEvidence: (projectID: string, id: string, note: string) => Effect.Effect<Info, NotFoundError>
  /** Records an independent verdict and moves the finding to confirmed or dismissed. */
  readonly setVerification: (
    projectID: string,
    id: string,
    verdict: Verdict,
    note?: string,
  ) => Effect.Effect<Info, NotFoundError>
  /** Removes every finding for the project, or only one session's findings when `sessionID` is given. */
  readonly clear: (projectID: string, sessionID?: string) => Effect.Effect<void>
}

export class Service extends Context.Service<Service, Interface>()("@opencode/Finding") {}

/** Dedupe key: the file and line plus the case-insensitive title. */
export function dedupeKey(input: { title: string; location: Location }) {
  const file = input.location.file.replace(/\\/g, "/").replace(/^\.\//, "").trim()
  return `${file}:${input.location.line ?? ""}\u0000${input.title.trim().toLowerCase()}`
}

const layer = Layer.effect(
  Service,
  Effect.gen(function* () {
    const kv = yield* KV.Service
    const bus = yield* Bus.Service

    const key = (projectID: string) => Prefix + projectID

    const at = (millis: number) => DateTime.makeUnsafe(millis)

    const load = Effect.fnUntraced(function* (projectID: string) {
      const stored = yield* kv.get(key(projectID))
      return Option.getOrElse(decode(stored), () => [] as readonly Info[])
    })

    const save = (projectID: string, findings: readonly Info[]) => kv.set(key(projectID), encode(findings))

    const publish = (projectID: string, id?: string) =>
      bus.publish(FindingSchema.Event.Updated, { projectID, ...(id === undefined ? {} : { id }) })

    return Service.of({
      list: Effect.fn("Finding.list")(function* (projectID, sessionID) {
        const findings = yield* load(projectID)
        if (sessionID === undefined) return findings
        return findings.filter((finding) => finding.sessionID === sessionID)
      }),
      get: Effect.fn("Finding.get")(function* (projectID, id) {
        return (yield* load(projectID)).find((finding) => finding.id === id)
      }),
      upsert: Effect.fn("Finding.upsert")(function* (projectID, sessionID, input) {
        const findings = yield* load(projectID)
        const now = yield* Clock.currentTimeMillis
        const index = findings.findIndex(
          (finding) => finding.sessionID === sessionID && dedupeKey(finding) === dedupeKey(input),
        )
        const existing = index === -1 ? undefined : findings[index]
        const info = Info.make({
          id: existing?.id ?? ID.create(),
          sessionID,
          title: input.title,
          severity: input.severity,
          location: input.location,
          // An edit never promotes a finding to confirmed or dismisses it; only verification does that.
          status: existing?.status ?? "suspected",
          evidence: existing?.evidence ?? [],
          verification: existing?.verification ?? [],
          ...(input.detail === undefined ? {} : { detail: input.detail }),
          time: { created: existing ? existing.time.created : at(now), updated: at(now) },
        })
        const next = index === -1 ? [...findings, info] : findings.map((item, at) => (at === index ? info : item))
        yield* save(projectID, next)
        yield* publish(projectID, info.id)
        return info
      }),
      addEvidence: Effect.fn("Finding.addEvidence")(function* (projectID, id, note) {
        const findings = yield* load(projectID)
        const index = findings.findIndex((finding) => finding.id === id)
        if (index === -1) return yield* new NotFoundError({ id })
        const finding = findings[index]
        const now = yield* Clock.currentTimeMillis
        const info = Info.make({
          ...finding,
          evidence: [...finding.evidence, { note, time: { created: at(now) } }],
          time: { ...finding.time, updated: at(now) },
        })
        yield* save(
          projectID,
          findings.map((item, at) => (at === index ? info : item)),
        )
        yield* publish(projectID, info.id)
        return info
      }),
      setVerification: Effect.fn("Finding.setVerification")(function* (projectID, id, verdict, note) {
        const findings = yield* load(projectID)
        const index = findings.findIndex((finding) => finding.id === id)
        if (index === -1) return yield* new NotFoundError({ id })
        const finding = findings[index]
        const now = yield* Clock.currentTimeMillis
        const info = Info.make({
          ...finding,
          status: verdict,
          verification: [
            ...finding.verification,
            { verdict, ...(note === undefined ? {} : { note }), time: { created: at(now) } },
          ],
          time: { ...finding.time, updated: at(now) },
        })
        yield* save(
          projectID,
          findings.map((item, at) => (at === index ? info : item)),
        )
        yield* publish(projectID, info.id)
        return info
      }),
      clear: Effect.fn("Finding.clear")(function* (projectID, sessionID) {
        if (sessionID === undefined) {
          yield* kv.remove(key(projectID))
        } else {
          const remaining = (yield* load(projectID)).filter((finding) => finding.sessionID !== sessionID)
          if (remaining.length === 0) yield* kv.remove(key(projectID))
          else yield* save(projectID, remaining)
        }
        yield* publish(projectID)
      }),
    })
  }),
)

export const node = makeGlobalNode({ service: Service, layer, deps: [KV.node, Bus.node] })
