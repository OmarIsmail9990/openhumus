import { expect, test } from "bun:test"
import { SessionBanner } from "../../src/component/session-banner"
import { renderLocal, session } from "../fixture/local"

test("shows the findings badge while the findings column is folded", async () => {
  await using setup = await renderLocal({
    children: () => <SessionBanner sessionID="ses_banner" findingsCount={3} />,
  })
  await setup.renderOnce()
  expect(setup.captureCharFrame()).toContain("◆ 3 findings")
})

test("hides the findings badge when nothing is open", async () => {
  await using setup = await renderLocal({
    children: () => <SessionBanner sessionID="ses_banner" findingsCount={0} />,
  })
  await setup.renderOnce()
  expect(setup.captureCharFrame()).not.toContain("findings")
})

test("hides the findings badge when the sidebar is configured off", async () => {
  await using setup = await renderLocal({
    config: { session: { sidebar: "hide" } },
    children: () => <SessionBanner sessionID="ses_banner" findingsCount={3} />,
  })
  await setup.renderOnce()
  expect(setup.captureCharFrame()).not.toContain("findings")
})

test("abbreviates a working directory under the home directory", async () => {
  await using setup = await renderLocal({
    sessions: [{ ...session("ses_banner"), location: { directory: "/tmp/opencode/home/project" } }],
    children: () => <SessionBanner sessionID="ses_banner" />,
  })
  await setup.data.session.sync("ses_banner")
  await setup.renderOnce()
  expect(setup.captureCharFrame()).toContain("~/project")
})
