import { expect, test } from "bun:test"
import {
  clampSessionTabsWidth,
  sessionTabsFitVertically,
  sessionTabsRailWidth,
  SESSION_FINDINGS_MIN_WIDTH,
  SESSION_SIDEBAR_MAX_WIDTH,
  SESSION_SIDEBAR_WIDTH,
  SESSION_TABS_COMPACT_WIDTH,
} from "../../src/ui/layout"

test("vertical tabs match the session sidebar and preserve readable content width", () => {
  expect(SESSION_SIDEBAR_WIDTH).toBe(42)
  expect(sessionTabsFitVertically(106)).toBe(true)
  expect(sessionTabsFitVertically(105)).toBe(false)
})

test("vertical tabs account for a resized width", () => {
  expect(sessionTabsFitVertically(124, 60)).toBe(true)
  expect(sessionTabsFitVertically(123, 60)).toBe(false)
})

test("vertical tab width preserves minimum rail and content widths", () => {
  expect(clampSessionTabsWidth(0, 120)).toBe(SESSION_TABS_COMPACT_WIDTH)
  expect(clampSessionTabsWidth(11, 120)).toBe(11)
  expect(clampSessionTabsWidth(12, 120)).toBe(12)
  expect(clampSessionTabsWidth(50, 120)).toBe(50)
  expect(clampSessionTabsWidth(100, 120)).toBe(SESSION_SIDEBAR_MAX_WIDTH)
  expect(clampSessionTabsWidth(100, 100)).toBe(56)
  expect(clampSessionTabsWidth(42, 54)).toBe(10)
  expect(sessionTabsFitVertically(69, SESSION_TABS_COMPACT_WIDTH)).toBe(true)
  expect(sessionTabsFitVertically(68, SESSION_TABS_COMPACT_WIDTH)).toBe(false)
})

test("the Findings column keeps its preferred width and folds below it", () => {
  expect(SESSION_FINDINGS_MIN_WIDTH).toBe(140)
})

test("the tabs rail keeps the full width, then a compact strip, then folds into dialogs", () => {
  expect(sessionTabsRailWidth(140)).toBe(SESSION_SIDEBAR_WIDTH)
  expect(sessionTabsRailWidth(106)).toBe(SESSION_SIDEBAR_WIDTH)
  // 100–105 cannot hold the full rail beside a readable transcript, so the strip folds.
  expect(sessionTabsRailWidth(105)).toBeUndefined()
  expect(sessionTabsRailWidth(100)).toBeUndefined()
  // 80–99 drops to the short-label strip instead of diagramming a whole column.
  expect(sessionTabsRailWidth(99)).toBe(SESSION_TABS_COMPACT_WIDTH)
  expect(sessionTabsRailWidth(80)).toBe(SESSION_TABS_COMPACT_WIDTH)
  expect(sessionTabsRailWidth(79)).toBeUndefined()
  expect(sessionTabsRailWidth(68)).toBeUndefined()
})

test("the compact strip honours a resized rail before falling back to the compact width", () => {
  expect(sessionTabsRailWidth(124, 60)).toBe(60)
  expect(sessionTabsRailWidth(123, 60)).toBeUndefined()
  expect(sessionTabsRailWidth(90, 60)).toBe(SESSION_TABS_COMPACT_WIDTH)
})
