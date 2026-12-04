import { Finding } from "@opencode/schema/finding"
import { Location } from "@opencode/schema/location"
import { Session } from "@opencode/schema/session"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema, OpenApi } from "effect/http-api"
import { LocationQuery, locationQueryOpenApi } from "./location.js"

const ClearQuery = Schema.Struct({
  ...LocationQuery.fields,
  sessionID: Schema.optional(Session.ID).annotateKey({
    description: "Delete only this session's findings. Omit to delete every finding in the project.",
  }),
})

export const FindingGroup = HttpApiGroup.make("server.finding")
  .add(
    HttpApiEndpoint.get("finding.list", "/api/finding", {
      query: LocationQuery,
      success: Location.response(Schema.Array(Finding.Info)),
    })
      .annotateMerge(locationQueryOpenApi)
      .annotateMerge(
        OpenApi.annotations({
          identifier: "finding.list",
          summary: "List findings",
          description: "List the bug findings recorded for the location's project.",
        }),
      ),
  )
  .add(
    HttpApiEndpoint.delete("finding.clear", "/api/finding", {
      query: ClearQuery,
      success: HttpApiSchema.NoContent,
    })
      .annotateMerge(locationQueryOpenApi)
      .annotateMerge(
        OpenApi.annotations({
          identifier: "finding.clear",
          summary: "Clear findings",
          description: "Remove the findings recorded for the location's project, or for one session.",
        }),
      ),
  )
  .annotateMerge(
    OpenApi.annotations({ title: "finding", description: "Project-scoped bug findings from Hunt mode." }),
  )
