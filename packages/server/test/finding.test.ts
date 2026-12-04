import { expect } from "bun:test"
import { Context, Effect, Layer } from "effect"
import { Finding } from "@opencode/core/finding"
import { Location } from "@opencode/core/location"
import { LocationServiceMap } from "@opencode/core/location-service-map"
import { AbsolutePath } from "@opencode/schema/schema"
import { tmpdir } from "../../core/test/fixture/tmpdir"
import { it } from "../../core/test/lib/effect"
import { serveRoutes } from "./fixture/routes"

it.live("lists and clears the findings recorded for a location's project", () =>
  Effect.gen(function* () {
    const tmp = yield* Effect.acquireDisposable(Effect.promise(() => tmpdir("opencode-finding-endpoint-")))
    const server = yield* serveRoutes({
      database: { path: ":memory:" },
      config: { directory: tmp.path },
      fs: { filewatcher: false },
      models: { fetch: false },
    })

    const ref = Location.Ref.make({ directory: AbsolutePath.make(tmp.path) })
    const context = yield* Layer.build(LocationServiceMap.Service.get(ref)).pipe(Effect.provide(server.context))
    const location = Context.get(context, Location.Service)
    const finding = Context.get(server.context, Finding.Service)

    const recorded = yield* finding.upsert(location.project.id, "ses_finding_endpoint", {
      title: "Off-by-one in eviction",
      severity: "high",
      location: { file: "packages/core/src/a.ts", line: 10 },
      detail: "The loop drops the last entry.",
    })
    yield* finding.upsert(location.project.id, "ses_finding_endpoint", {
      title: "Second finding",
      severity: "low",
      location: { file: "packages/core/src/b.ts" },
    })

    const url = new URL("/api/finding", "http://opencode.local")
    url.searchParams.set("location[directory]", tmp.path)
    const response = yield* Effect.promise(() => server.fetch(url))
    expect(response.status).toBe(200)
    const body: unknown = yield* Effect.promise(() => response.json())
    if (!isRecord(body) || !Array.isArray(body["data"])) throw new Error("Expected a finding list response")
    expect(body["data"]).toHaveLength(2)
    expect(body["data"]).toContainEqual(
      expect.objectContaining({
        id: recorded.id,
        title: recorded.title,
        severity: "high",
        status: "suspected",
        location: { file: "packages/core/src/a.ts", line: 10 },
      }),
    )

    const cleared = yield* Effect.promise(() =>
      server.fetch(url, { method: "DELETE" }),
    )
    expect(cleared.status).toBe(204)
    expect(yield* finding.list(location.project.id)).toEqual([])

    const after = yield* Effect.promise(() => server.fetch(url))
    const afterBody: unknown = yield* Effect.promise(() => after.json())
    if (!isRecord(afterBody) || !Array.isArray(afterBody["data"])) throw new Error("Expected a finding list response")
    expect(afterBody["data"]).toEqual([])
  }),
)

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
