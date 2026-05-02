import { describe, expect, it } from "vitest"
import { AutomationStatus } from "@budibase/types"
import {
  FAILURE_STATUSES,
  QUICK_FILTER_OPTIONS,
  applyQuickFilter,
  parseFilterParamsFromSearchParams,
  buildSearchParamsFromFilterState,
  formatDuration,
  resolveEffectiveFilterParams,
  type AutomationLogFilterState,
} from "../automations/logFilters"

describe("logFilters helper", () => {
  describe("FAILURE_STATUSES", () => {
    it("should contain all failure statuses", () => {
      expect(FAILURE_STATUSES).toEqual([
        AutomationStatus.ERROR,
        AutomationStatus.STOPPED_ERROR,
        AutomationStatus.TIMED_OUT,
      ])
    })

    it("should not contain success status", () => {
      expect(FAILURE_STATUSES).not.toContain(AutomationStatus.SUCCESS)
    })
  })

  describe("QUICK_FILTER_OPTIONS", () => {
    it("should have null, failures, success options", () => {
      const values = QUICK_FILTER_OPTIONS.map(o => o.value)
      expect(values).toEqual([null, "failures", "success"])
    })
  })

  describe("applyQuickFilter", () => {
    it("should map 'failures' to FAILURE_STATUSES array", () => {
      const result = applyQuickFilter("failures")
      expect(result.statuses).toEqual(FAILURE_STATUSES)
      expect(result.status).toBeUndefined()
    })

    it("should map 'success' to SUCCESS status", () => {
      const result = applyQuickFilter("success")
      expect(result.status).toEqual(AutomationStatus.SUCCESS)
      expect(result.statuses).toBeUndefined()
    })

    it("should map null quick filter to empty", () => {
      const result = applyQuickFilter(null)
      expect(result.status).toBeUndefined()
      expect(result.statuses).toBeUndefined()
    })

    it("should handle undefined quick filter", () => {
      const result = applyQuickFilter(undefined)
      expect(result.status).toBeUndefined()
      expect(result.statuses).toBeUndefined()
    })
  })

  describe("parseFilterParamsFromSearchParams", () => {
    it("should parse quickFilter=failures", () => {
      const params = new URLSearchParams("quickFilter=failures")
      const result = parseFilterParamsFromSearchParams(params)
      expect(result.quickFilter).toEqual("failures")
    })

    it("should parse quickFilter=success", () => {
      const params = new URLSearchParams("quickFilter=success")
      const result = parseFilterParamsFromSearchParams(params)
      expect(result.quickFilter).toEqual("success")
    })

    it("should ignore invalid quickFilter values", () => {
      const params = new URLSearchParams("quickFilter=invalid")
      const result = parseFilterParamsFromSearchParams(params)
      expect(result.quickFilter).toBeUndefined()
    })

    it("should parse status", () => {
      const params = new URLSearchParams("status=error")
      const result = parseFilterParamsFromSearchParams(params)
      expect(result.status).toEqual("error")
    })

    it("should parse timeRange", () => {
      const params = new URLSearchParams("timeRange=1-d")
      const result = parseFilterParamsFromSearchParams(params)
      expect(result.timeRange).toEqual("1-d")
    })

    it("should parse durationGte as number", () => {
      const params = new URLSearchParams("durationGte=1000")
      const result = parseFilterParamsFromSearchParams(params)
      expect(result.durationGte).toEqual(1000)
    })

    it("should parse durationLte as number", () => {
      const params = new URLSearchParams("durationLte=5000")
      const result = parseFilterParamsFromSearchParams(params)
      expect(result.durationLte).toEqual(5000)
    })

    it("should ignore invalid numeric duration values", () => {
      const params = new URLSearchParams("durationGte=abc")
      const result = parseFilterParamsFromSearchParams(params)
      expect(result.durationGte).toBeUndefined()
    })

    it("should parse hasRetry=true and set attemptGte=1", () => {
      const params = new URLSearchParams("hasRetry=true")
      const result = parseFilterParamsFromSearchParams(params)
      expect(result.hasRetry).toEqual(true)
      expect(result.attemptGte).toEqual(1)
    })

    it("should parse attemptGte as number", () => {
      const params = new URLSearchParams("attemptGte=2")
      const result = parseFilterParamsFromSearchParams(params)
      expect(result.attemptGte).toEqual(2)
    })

    it("should parse combined filters", () => {
      const params = new URLSearchParams(
        "quickFilter=failures&durationGte=1000&attemptGte=1"
      )
      const result = parseFilterParamsFromSearchParams(params)
      expect(result.quickFilter).toEqual("failures")
      expect(result.durationGte).toEqual(1000)
      expect(result.attemptGte).toEqual(1)
    })

    it("should handle empty params", () => {
      const params = new URLSearchParams("")
      const result = parseFilterParamsFromSearchParams(params)
      expect(result).toEqual({})
    })
  })

  describe("buildSearchParamsFromFilterState", () => {
    it("should build params with quickFilter", () => {
      const state: Partial<AutomationLogFilterState> = {
        quickFilter: "failures",
      }
      const params = buildSearchParamsFromFilterState(state)
      expect(params.get("quickFilter")).toEqual("failures")
    })

    it("should build params with status", () => {
      const state: Partial<AutomationLogFilterState> = {
        status: AutomationStatus.ERROR,
      }
      const params = buildSearchParamsFromFilterState(state)
      expect(params.get("status")).toEqual("error")
    })

    it("should build params with timeRange", () => {
      const state: Partial<AutomationLogFilterState> = {
        timeRange: "1-d",
      }
      const params = buildSearchParamsFromFilterState(state)
      expect(params.get("timeRange")).toEqual("1-d")
    })

    it("should build params with duration range", () => {
      const state: Partial<AutomationLogFilterState> = {
        durationGte: 1000,
        durationLte: 5000,
      }
      const params = buildSearchParamsFromFilterState(state)
      expect(params.get("durationGte")).toEqual("1000")
      expect(params.get("durationLte")).toEqual("5000")
    })

    it("should build params with hasRetry", () => {
      const state: Partial<AutomationLogFilterState> = {
        hasRetry: true,
      }
      const params = buildSearchParamsFromFilterState(state)
      expect(params.get("hasRetry")).toEqual("true")
    })

    it("should build params with attemptGte", () => {
      const state: Partial<AutomationLogFilterState> = {
        attemptGte: 2,
      }
      const params = buildSearchParamsFromFilterState(state)
      expect(params.get("attemptGte")).toEqual("2")
    })

    it("should build combined params", () => {
      const state: Partial<AutomationLogFilterState> = {
        quickFilter: "failures",
        durationGte: 1000,
        attemptGte: 1,
      }
      const params = buildSearchParamsFromFilterState(state)
      expect(params.get("quickFilter")).toEqual("failures")
      expect(params.get("durationGte")).toEqual("1000")
      expect(params.get("attemptGte")).toEqual("1")
    })

    it("should build empty params for empty state", () => {
      const params = buildSearchParamsFromFilterState({})
      expect(params.toString()).toEqual("")
    })
  })

  describe("parse -> build roundtrip", () => {
    it("should roundtrip failures filter", () => {
      const original = "quickFilter=failures&durationGte=1000"
      const parsed = parseFilterParamsFromSearchParams(
        new URLSearchParams(original)
      )
      const rebuilt = buildSearchParamsFromFilterState(parsed)
      expect(rebuilt.get("quickFilter")).toEqual("failures")
      expect(rebuilt.get("durationGte")).toEqual("1000")
    })

    it("should roundtrip hasRetry", () => {
      const original = "hasRetry=true"
      const parsed = parseFilterParamsFromSearchParams(
        new URLSearchParams(original)
      )
      expect(parsed.hasRetry).toEqual(true)
      expect(parsed.attemptGte).toEqual(1)
    })
  })

  describe("formatDuration", () => {
    it("should format milliseconds", () => {
      expect(formatDuration(500)).toEqual("500ms")
      expect(formatDuration(999)).toEqual("999ms")
    })

    it("should format seconds", () => {
      expect(formatDuration(1000)).toEqual("1.0s")
      expect(formatDuration(1500)).toEqual("1.5s")
      expect(formatDuration(59999)).toEqual("60.0s")
    })

    it("should format minutes", () => {
      expect(formatDuration(60000)).toEqual("1.0m")
      expect(formatDuration(90000)).toEqual("1.5m")
    })

    it("should return empty string for null/undefined", () => {
      expect(formatDuration(null)).toEqual("")
      expect(formatDuration(undefined)).toEqual("")
    })
  })

  describe("resolveEffectiveFilterParams", () => {
    it("should resolve quickFilter=failures to statuses array", () => {
      const result = resolveEffectiveFilterParams({ quickFilter: "failures" })
      expect(result.statuses).toEqual(FAILURE_STATUSES)
      expect(result.status).toBeUndefined()
    })

    it("should resolve quickFilter=success to status=SUCCESS", () => {
      const result = resolveEffectiveFilterParams({ quickFilter: "success" })
      expect(result.status).toEqual(AutomationStatus.SUCCESS)
      expect(result.statuses).toBeUndefined()
    })

    it("should resolve status when no quickFilter", () => {
      const result = resolveEffectiveFilterParams({
        status: AutomationStatus.ERROR,
      })
      expect(result.status).toEqual(AutomationStatus.ERROR)
    })

    it("should let quickFilter override status", () => {
      const result = resolveEffectiveFilterParams({
        quickFilter: "success",
        status: AutomationStatus.ERROR,
      })
      expect(result.status).toEqual(AutomationStatus.SUCCESS)
    })

    it("should resolve attemptGte from state", () => {
      const result = resolveEffectiveFilterParams({ attemptGte: 2 })
      expect(result.attemptGte).toEqual(2)
    })

    it("should resolve hasRetry to attemptGte=1", () => {
      const result = resolveEffectiveFilterParams({ hasRetry: true })
      expect(result.attemptGte).toEqual(1)
    })

    it("should prefer explicit attemptGte over hasRetry", () => {
      const result = resolveEffectiveFilterParams({
        hasRetry: true,
        attemptGte: 3,
      })
      expect(result.attemptGte).toEqual(3)
    })

    it("should resolve combined filters", () => {
      const result = resolveEffectiveFilterParams({
        quickFilter: "failures",
        attemptGte: 1,
      })
      expect(result.statuses).toEqual(FAILURE_STATUSES)
      expect(result.attemptGte).toEqual(1)
    })
  })
})
