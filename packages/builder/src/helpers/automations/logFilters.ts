import { AutomationStatus } from "@budibase/types"

export const FAILURE_STATUSES: AutomationStatus[] = [
  AutomationStatus.ERROR,
  AutomationStatus.STOPPED_ERROR,
  AutomationStatus.TIMED_OUT,
]

export const QUICK_FILTER_OPTIONS = [
  { value: null, label: "All runs" },
  { value: "failures", label: "Failures only" },
  { value: "success", label: "Success only" },
] as const

export type QuickFilterValue = (typeof QUICK_FILTER_OPTIONS)[number]["value"]

export interface AutomationLogFilterState {
  status?: AutomationStatus
  statuses?: AutomationStatus[]
  timeRange?: string
  quickFilter?: QuickFilterValue
  durationGte?: number
  durationLte?: number
  hasRetry?: boolean
  attemptGte?: number
}

export interface AutomationLogAPIParams {
  status?: AutomationStatus
  statuses?: AutomationStatus[]
  startDate?: string
  page?: string
  durationGte?: number
  durationLte?: number
  attemptGte?: number
}

export function applyQuickFilter(quickFilter: QuickFilterValue): {
  status?: AutomationStatus
  statuses?: AutomationStatus[]
} {
  if (quickFilter === "failures") {
    return {
      statuses: [...FAILURE_STATUSES],
      status: undefined,
    }
  } else if (quickFilter === "success") {
    return {
      status: AutomationStatus.SUCCESS,
      statuses: undefined,
    }
  }
  return {
    status: undefined,
    statuses: undefined,
  }
}

export function parseFilterParamsFromSearchParams(
  searchParams: URLSearchParams
): Partial<AutomationLogFilterState> {
  const state: Partial<AutomationLogFilterState> = {}

  const status = searchParams.get("status")
  if (status) {
    state.status = status as AutomationStatus
  }

  const timeRange = searchParams.get("timeRange")
  if (timeRange) {
    state.timeRange = timeRange
  }

  const quickFilter = searchParams.get("quickFilter")
  if (quickFilter === "failures" || quickFilter === "success") {
    state.quickFilter = quickFilter
  }

  const durationGteRaw = searchParams.get("durationGte")
  if (durationGteRaw) {
    const durationGte = parseInt(durationGteRaw)
    if (!isNaN(durationGte)) {
      state.durationGte = durationGte
    }
  }

  const durationLteRaw = searchParams.get("durationLte")
  if (durationLteRaw) {
    const durationLte = parseInt(durationLteRaw)
    if (!isNaN(durationLte)) {
      state.durationLte = durationLte
    }
  }

  const hasRetry = searchParams.get("hasRetry")
  if (hasRetry === "true") {
    state.hasRetry = true
    state.attemptGte = 1
  }

  const attemptGteRaw = searchParams.get("attemptGte")
  if (attemptGteRaw) {
    const attemptGte = parseInt(attemptGteRaw)
    if (!isNaN(attemptGte)) {
      state.attemptGte = attemptGte
    }
  }

  return state
}

export function buildSearchParamsFromFilterState(
  state: Partial<AutomationLogFilterState>
): URLSearchParams {
  const params = new URLSearchParams()

  if (state.status) {
    params.set("status", state.status)
  }
  if (state.timeRange) {
    params.set("timeRange", state.timeRange)
  }
  if (state.quickFilter) {
    params.set("quickFilter", state.quickFilter)
  }
  if (state.durationGte !== undefined) {
    params.set("durationGte", state.durationGte.toString())
  }
  if (state.durationLte !== undefined) {
    params.set("durationLte", state.durationLte.toString())
  }
  if (state.hasRetry) {
    params.set("hasRetry", "true")
  }
  if (state.attemptGte !== undefined) {
    params.set("attemptGte", state.attemptGte.toString())
  }

  return params
}

export function formatDuration(ms: number | undefined | null): string {
  if (ms === undefined || ms === null) return ""
  if (ms < 1000) return `${ms}ms`
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`
  return `${(ms / 60000).toFixed(1)}m`
}

export function resolveEffectiveFilterParams(
  state: Partial<AutomationLogFilterState>
): { status?: AutomationStatus; statuses?: AutomationStatus[]; attemptGte?: number } {
  let result: {
    status?: AutomationStatus
    statuses?: AutomationStatus[]
    attemptGte?: number
  } = {}

  if (state.quickFilter) {
    const quickFilterResult = applyQuickFilter(state.quickFilter)
    result = { ...result, ...quickFilterResult }
  } else if (state.status) {
    result.status = state.status
    result.statuses = undefined
  }

  if (state.attemptGte !== undefined && state.attemptGte > 0) {
    result.attemptGte = state.attemptGte
  } else if (state.hasRetry) {
    result.attemptGte = 1
  }

  return result
}
