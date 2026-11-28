import { Finding } from "@opencode/core/finding"
import { Location } from "@opencode/core/location"
import { Effect } from "effect"
import { HttpApiBuilder, HttpApiSchema } from "effect/http-api"
import { Api } from "../api"
import { response } from "../location"

export const FindingHandler = HttpApiBuilder.group(Api, "server.finding", (handlers) =>
  handlers
    .handle("finding.list", () =>
      response(
        Effect.gen(function* () {
          const location = yield* Location.Service
          const finding = yield* Finding.Service
          return yield* finding.list(location.project.id)
        }),
      ),
    )
    .handle("finding.clear", () =>
      Effect.gen(function* () {
        const location = yield* Location.Service
        const finding = yield* Finding.Service
        yield* finding.clear(location.project.id)
        return HttpApiSchema.NoContent.make()
      }),
    ),
)
