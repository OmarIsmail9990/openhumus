export * as Finding from "./finding.js"

import { Schema } from "effect"
import { ephemeral, inventory } from "./event.js"
import { ascending } from "./identifier.js"
import { DateTimeUtcFromMillis, optional, statics } from "./schema.js"

export const ID = Schema.String.check(Schema.isStartingWith("fnd_")).pipe(
  Schema.brand("Finding.ID"),
  Schema.annotate({ identifier: "Finding.ID" }),
  statics((schema) => ({ create: () => schema.make("fnd_" + ascending()) })),
)
export type ID = typeof ID.Type

export const Severity = Schema.Literals(["critical", "high", "medium", "low", "info"]).annotate({
  identifier: "Finding.Severity",
  description: "How severe the defect is if it is real.",
})
export type Severity = typeof Severity.Type

export const Status = Schema.Literals(["suspected", "confirmed", "dismissed"]).annotate({
  identifier: "Finding.Status",
  description:
    "Where the finding stands: suspected is a lead, confirmed is backed by independent verification, dismissed is ruled out.",
})
export type Status = typeof Status.Type

export const Verdict = Schema.Literals(["confirmed", "dismissed"]).annotate({
  identifier: "Finding.Verdict",
  description: "The outcome of an independent verification attempt.",
})
export type Verdict = typeof Verdict.Type

export interface Location extends Schema.Schema.Type<typeof Location> {}
export const Location = Schema.Struct({
  file: Schema.String.annotate({ description: "Path to the file, such as packages/core/src/foo.ts." }),
  line: optional(Schema.Int.check(Schema.isGreaterThan(0))).annotate({
    description: "Line number where the defect lives.",
  }),
}).annotate({ identifier: "Finding.Location" })

export interface Evidence extends Schema.Schema.Type<typeof Evidence> {}
export const Evidence = Schema.Struct({
  note: Schema.String.annotate({
    description: "What was observed, the command or test that produced it, and what it means.",
  }),
  time: Schema.Struct({ created: DateTimeUtcFromMillis }),
}).annotate({ identifier: "Finding.Evidence" })

export interface Verification extends Schema.Schema.Type<typeof Verification> {}
export const Verification = Schema.Struct({
  verdict: Verdict,
  note: Schema.String.pipe(optional).annotate({ description: "What the verifier reproduced or ruled out." }),
  time: Schema.Struct({ created: DateTimeUtcFromMillis }),
}).annotate({ identifier: "Finding.Verification" })

export interface Info extends Schema.Schema.Type<typeof Info> {}
export const Info = Schema.Struct({
  id: ID,
  sessionID: Schema.String.annotate({ description: "Session that recorded the finding. Findings belong to it." }),
  title: Schema.String,
  severity: Severity,
  status: Status,
  location: Location,
  detail: Schema.String.pipe(optional).annotate({ description: "One or two sentences on how it fails." }),
  evidence: Schema.Array(Evidence),
  verification: Schema.Array(Verification),
  time: Schema.Struct({ created: DateTimeUtcFromMillis, updated: DateTimeUtcFromMillis }),
}).annotate({ identifier: "Finding.Info" })

const Updated = ephemeral({
  type: "finding.updated",
  schema: {
    projectID: Schema.String.annotate({ description: "Project whose findings changed." }),
    id: Schema.String.pipe(optional).annotate({
      description: "The finding that changed, when a single finding was touched.",
    }),
  },
})
export const Event = { Updated, Definitions: inventory(Updated) }
