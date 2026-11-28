import { Finding } from "@opencode/schema/finding"
import { Location } from "@opencode/schema/location"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema, OpenApi } from "effect/http-api"
import { LocationQuery, locationQueryOpenApi } from "./location.js"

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
      query: LocationQuery,
      success: HttpApiSchema.NoContent,
    })
      .annotateMerge(locationQueryOpenApi)
      .annotateMerge(
        OpenApi.annotations({
          identifier: "finding.clear",
          summary: "Clear findings",
          description: "Remove every finding recorded for the location's project.",
        }),
      ),
  )
  .annotateMerge(
    OpenApi.annotations({ title: "finding", description: "Project-scoped bug findings from Hunt mode." }),
  )
