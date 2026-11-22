import { ProviderDriverKind } from "@t3tools/contracts";
import { collectLimitPools, type LimitAccount } from "@t3tools/shared/usageLimits";
import { describe, expect, it } from "vite-plus/test";

import {
  DEFAULT_SIDEBAR_USAGE_PREFERENCES,
  formatDisplayedPercent,
  readSidebarUsagePreferences,
  resolveUsageUrgencyTone,
  saveSidebarUsagePreferences,
  selectDetailedSummaryWindows,
  selectHeadlineWindow,
  selectSidebarLimitWindows,
  shortWindowTag,
} from "./sidebarUsagePreferences";

describe("sidebarUsagePreferences", () => {
  it("formats remaining and used percentages and clamps out-of-range inputs", () => {
    expect(formatDisplayedPercent(11.6, "left")).toBe(88);
    expect(formatDisplayedPercent(11.6, "used")).toBe(12);
    expect(formatDisplayedPercent(-5, "left")).toBe(100);
    expect(formatDisplayedPercent(120, "used")).toBe(100);
  });

  it("classifies urgency tones at 80% and 95% used thresholds", () => {
    expect(resolveUsageUrgencyTone(0)).toBe("normal");
    expect(resolveUsageUrgencyTone(79.9)).toBe("normal");
    expect(resolveUsageUrgencyTone(80)).toBe("warning");
    expect(resolveUsageUrgencyTone(94.9)).toBe("warning");
    expect(resolveUsageUrgencyTone(95)).toBe("critical");
  });

  it("simplifies Antigravity sidebar windows to Gemini 5h and weekly (plus weekly Neon if present)", () => {
    const now = Date.parse("2026-11-16T08:00:00Z");
    const makeAccount = (extraWindows: LimitAccount["limits"]["windows"] = []): LimitAccount => ({
      key: "env:antigravity",
      driver: ProviderDriverKind.make("antigravity"),
      displayName: "Antigravity",
      email: "user@example.com",
      plan: "Google account",
      accentColor: undefined,
      environments: [],
      sourceLabel: null,
      redeem: null,
      limits: {
        checkedAt: "2026-11-16T08:00:00Z",
        windows: [
          {
            id: "gemini-5h",
            label: "Gemini · 5-hour",
            kind: "session",
            usedPercent: 15,
            windowDurationMins: 300,
          },
          {
            id: "gemini-weekly",
            label: "Gemini · Weekly",
            kind: "weekly",
            usedPercent: 5,
            windowDurationMins: 10080,
          },
          {
            id: "3p-5h",
            label: "Claude & GPT (shared) · 5-hour",
            kind: "session",
            usedPercent: 90,
            windowDurationMins: 300,
          },
          {
            id: "3p-weekly",
            label: "Claude & GPT (shared) · Weekly",
            kind: "weekly",
            usedPercent: 80,
            windowDurationMins: 10080,
          },
          {
            id: "gemini-argon-wtu-weekly",
            label: "Gemini 4 Argon · Weekly",
            kind: "weekly",
            usedPercent: 60,
            windowDurationMins: 10080,
          },
          ...extraWindows,
        ],
      },
    });

    const [pool] = collectLimitPools([makeAccount()], now);
    expect(pool).toBeDefined();
    const sidebarWindows = selectSidebarLimitWindows(pool!);
    expect(sidebarWindows.map((window) => window.id)).toEqual(["gemini-5h", "gemini-weekly"]);

    const headline = selectHeadlineWindow(sidebarWindows);
    expect(headline?.id).toBe("gemini-5h");
    expect(shortWindowTag(ProviderDriverKind.make("antigravity"), headline!, pool!)).toBe("5h");

    const detailed = selectDetailedSummaryWindows(pool!);
    expect(detailed.map((item) => ({ tag: item.tag, used: item.window.usedPercent }))).toEqual([
      { tag: "5h", used: 15 },
      { tag: "wk", used: 5 },
    ]);

    const [poolWithNeon] = collectLimitPools(
      [
        makeAccount([
          {
            id: "gemini-neon-wtu-weekly",
            label: "Gemini 4 Neon · Weekly",
            kind: "weekly",
            usedPercent: 25,
            windowDurationMins: 10080,
          },
        ]),
      ],
      now,
    );
    expect(selectSidebarLimitWindows(poolWithNeon!).map((window) => window.id)).toEqual([
      "gemini-5h",
      "gemini-weekly",
      "gemini-neon-wtu-weekly",
    ]);
    expect(
      selectDetailedSummaryWindows(poolWithNeon!).map((item) => ({
        tag: item.tag,
        used: item.window.usedPercent,
      })),
    ).toEqual([
      { tag: "5h", used: 15 },
      { tag: "wk", used: 5 },
      { tag: "Neon", used: 25 },
    ]);
  });

  it("persists and reads preferences via localStorage", () => {
    expect(readSidebarUsagePreferences()).toEqual(DEFAULT_SIDEBAR_USAGE_PREFERENCES);
    saveSidebarUsagePreferences({ mode: "detailed", unit: "used" });
    expect(readSidebarUsagePreferences()).toEqual({ mode: "detailed", unit: "used" });
    saveSidebarUsagePreferences(DEFAULT_SIDEBAR_USAGE_PREFERENCES);
  });
});
