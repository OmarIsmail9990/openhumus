import { expect, test } from "bun:test"
import { ModelPanel } from "../../src/component/model-panel"
import { model, renderLocal } from "../fixture/local"

test("shows the selected model and its provider", async () => {
  await using setup = await renderLocal({
    children: () => <ModelPanel width={42} />,
  })
  await setup.renderOnce()
  const frame = setup.captureCharFrame()
  expect(frame).toContain("first")
  expect(frame).toContain("provider")
  expect(frame).toContain("Model")
})

test("labels a selected reasoning variant beside the provider", async () => {
  await using setup = await renderLocal({
    models: [model("first", ["high", "low"])],
    children: () => <ModelPanel width={42} />,
  })
  await setup.local.model.variant.set("high")
  await setup.renderOnce()
  expect(setup.captureCharFrame()).toContain("reasoning · high")
})
