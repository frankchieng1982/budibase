<script>
  import {
    Body,
    Select,
    notifications,
    Pagination,
    Button,
    Icon,
    Toggle,
    TextInput,
  } from "@budibase/bbui"
  import Panel from "@/components/design/Panel.svelte"
  import { automationStore } from "@/stores/builder"
  import { licensing, auth } from "@/stores/portal"
  import { createPaginationStore } from "@/helpers/pagination"
  import {
    FAILURE_STATUSES,
    QUICK_FILTER_OPTIONS,
    applyQuickFilter as applyQuickFilterFromHelper,
    parseFilterParamsFromSearchParams,
    buildSearchParamsFromFilterState,
    formatDuration as formatDurationFromHelper,
    resolveEffectiveFilterParams,
    type QuickFilterValue,
    type AutomationLogFilterState,
  } from "@/helpers/automations/logFilters"
  import { onMount } from "svelte"
  import dayjs from "dayjs"
  import StatusRenderer from "@/settings/pages/automations/_components/StatusRenderer.svelte"
  import { AutomationStatus } from "@budibase/types"

  export let automation
  export let onSelectLog = () => {}
  export let selectedLog = null

  let pageInfo = createPaginationStore()
  let runHistory = null
  let loaded = false
  let totalLogs = 0
  let showAdvancedFilters = false

  let filterState: AutomationLogFilterState = {
    status: undefined,
    statuses: undefined,
    timeRange: undefined,
    quickFilter: undefined,
    durationGte: undefined,
    durationLte: undefined,
    hasRetry: false,
    attemptGte: undefined,
  }

  const AUTOMATION_LOG_PAGE_SIZE = 10

  const allTimeOptions = [
    { value: "90-d", label: "Past 90 days" },
    { value: "30-d", label: "Past 30 days" },
    { value: "1-w", label: "Past week" },
    { value: "1-d", label: "Past day" },
    { value: "1-h", label: "Past 1 hour" },
    { value: "15-m", label: "Past 15 mins" },
    { value: "5-m", label: "Past 5 mins" },
  ]

  const statusOptions = [
    { value: AutomationStatus.SUCCESS, label: "Success" },
    { value: AutomationStatus.ERROR, label: "Error" },
    { value: AutomationStatus.STOPPED, label: "Stopped" },
    { value: AutomationStatus.STOPPED_ERROR, label: "Stopped - Error" },
    { value: AutomationStatus.TIMED_OUT, label: "Timed out" },
  ]

  $: automationLogRetentionDays =
    $licensing.license?.quotas?.constant?.automationLogRetentionDays?.value || 1

  $: timeOptions = allTimeOptions.filter(option => {
    if ($licensing.isFreePlan) {
      return ["1-d", "1-h", "15-m", "5-m"].includes(option.value)
    }
    if (!$licensing.isEnterprisePlan) {
      const retentionDays = automationLogRetentionDays
      if (retentionDays <= 1) {
        return ["1-d", "1-h", "15-m", "5-m"].includes(option.value)
      } else if (retentionDays <= 7) {
        return !["90-d", "30-d"].includes(option.value)
      } else if (retentionDays <= 30) {
        return option.value !== "90-d"
      }
    }
    return true
  })

  $: showUpgradeButton =
    !$licensing.isEnterprisePlan && $auth?.user?.accountPortalAccess

  $: effectiveParams = resolveEffectiveFilterParams(filterState)

  $: {
    const { status, statuses } = effectiveParams
    filterState.status = status
    filterState.statuses = statuses
  }

  function getUrlParams(): Partial<AutomationLogFilterState> {
    const params = new URLSearchParams(window.location.search)
    return parseFilterParamsFromSearchParams(params)
  }

  function updateUrlParams() {
    const params = buildSearchParamsFromFilterState(filterState)
    const newUrl = `${window.location.pathname}${params.toString() ? "?" + params.toString() : ""}`
    window.history.replaceState({}, "", newUrl)
  }

  function loadFiltersFromUrl() {
    const params = getUrlParams()
    filterState = {
      status: params.status,
      statuses: params.statuses,
      timeRange: params.timeRange,
      quickFilter: params.quickFilter as QuickFilterValue,
      durationGte: params.durationGte,
      durationLte: params.durationLte,
      hasRetry: params.hasRetry || false,
      attemptGte: params.attemptGte,
    }

    if (filterState.quickFilter) {
      const result = applyQuickFilterFromHelper(filterState.quickFilter)
      filterState.status = result.status
      filterState.statuses = result.statuses
    }
  }

  function syncQuickFilterToState() {
    if (filterState.quickFilter) {
      const result = applyQuickFilterFromHelper(filterState.quickFilter)
      filterState.status = result.status
      filterState.statuses = result.statuses
    }
  }

  function getAttemptGteForFetch(): number | undefined {
    if (filterState.attemptGte !== undefined && filterState.attemptGte > 0) {
      return filterState.attemptGte
    }
    if (filterState.hasRetry) {
      return 1
    }
    return undefined
  }

  $: syncQuickFilterToState()

  $: pageInfo.reset(),
    filterState.status,
    filterState.timeRange,
    filterState.quickFilter,
    filterState.durationGte,
    filterState.durationLte,
    filterState.hasRetry,
    filterState.attemptGte

  $: page = $pageInfo.page
  $: fetchLogs(automation._id, page, true)
  $: if (loaded) {
    updateUrlParams()
  }

  async function fetchLogs(
    automationId: string,
    page: string | undefined,
    force = false
  ) {
    if (!force && !loaded) {
      return
    }
    let startDate = null
    if (filterState.timeRange) {
      const [length, units] = filterState.timeRange.split("-")
      startDate = dayjs().subtract(length, units)
    }

    const attemptGteForFetch = getAttemptGteForFetch()

    const logOptions: any = {
      automationId,
      page,
      startDate,
    }

    if (filterState.statuses && filterState.statuses.length > 0) {
      logOptions.statuses = filterState.statuses
    } else if (filterState.status) {
      logOptions.status = filterState.status
    }

    if (
      filterState.durationGte !== undefined &&
      !isNaN(filterState.durationGte)
    ) {
      logOptions.durationGte = filterState.durationGte
    }
    if (
      filterState.durationLte !== undefined &&
      !isNaN(filterState.durationLte)
    ) {
      logOptions.durationLte = filterState.durationLte
    }
    if (attemptGteForFetch !== undefined) {
      logOptions.attemptGte = attemptGteForFetch
    }

    try {
      const response = await automationStore.actions.getLogs(logOptions)
      pageInfo.fetched(response.hasNextPage, response.nextPage)
      totalLogs = response.totalLogs
      runHistory = response.data
    } catch (error) {
      notifications.error("Error fetching automation logs")
      console.error(error)
    }
  }

  function formatDuration(ms: number | undefined | null): string {
    return formatDurationFromHelper(ms)
  }

  function handleHasRetryChange(newValue: boolean) {
    filterState.hasRetry = newValue
    if (newValue) {
      filterState.attemptGte = 1
    } else {
      filterState.attemptGte = undefined
    }
  }

  onMount(async () => {
    loadFiltersFromUrl()
    await fetchLogs(automation._id, undefined, true)
    loaded = true
  })
</script>

<!-- svelte-ignore a11y-no-static-element-interactions -->
<div class="container">
  <Panel title="Logs" customWidth={400} borderLeft borderBottomHeader={false}>
    <div class="logs-panel-content">
      <div class="quick-filters">
        <Select
          placeholder="Quick filter"
          label="Quick filter"
          bind:value={filterState.quickFilter}
          options={QUICK_FILTER_OPTIONS}
        />
      </div>

      <div class="filters">
        <div class="filter-group">
          <Select
            placeholder="All statuses"
            label="Status"
            bind:value={filterState.status}
            options={statusOptions}
            disabled={filterState.quickFilter !== undefined && filterState.quickFilter !== null}
          />
        </div>
        <div class="filter-group">
          <Select
            placeholder="All time"
            label="Date range"
            bind:value={filterState.timeRange}
            options={timeOptions}
          />
        </div>
      </div>

      <div class="advanced-filter-toggle">
        <Button
          size="S"
          secondary
          on:click={() => (showAdvancedFilters = !showAdvancedFilters)}
        >
          <Icon name={showAdvancedFilters ? "ChevronUp" : "ChevronDown"} size="S" />
          {showAdvancedFilters ? "Hide" : "Show"} advanced filters
        </Button>
      </div>

      {#if showAdvancedFilters}
        <div class="advanced-filters">
          <div class="filter-row">
            <div class="filter-group">
              <Toggle
                text="With retries only"
                value={filterState.hasRetry}
                on:change={e => handleHasRetryChange(e.detail)}
              />
            </div>
          </div>

          <div class="filter-row">
            <div class="filter-group">
              <label class="filter-label">Duration (ms)</label>
              <div class="duration-filters">
                <TextInput
                  placeholder="Min"
                  type="number"
                  bind:value={filterState.durationGte}
                />
                <span class="separator">-</span>
                <TextInput
                  placeholder="Max"
                  type="number"
                  bind:value={filterState.durationLte}
                />
              </div>
            </div>
          </div>
        </div>
      {/if}

      <!-- Free plan message and upgrade prompt -->
      {#if $licensing.isFreePlan}
        <div class="plan-info">
          <div class="plan-message">
            <Icon name="Info" size="S" />
            <Body size="S">
              Free plan stores up to {automationLogRetentionDays} day{automationLogRetentionDays ===
              1
                ? ""
                : "s"} of automation history
            </Body>
          </div>
          {#if showUpgradeButton}
            <Button size="S" cta on:click={$licensing.goToUpgradePage}>
              Get more history
            </Button>
          {/if}
        </div>
      {/if}

      {#if runHistory}
        <div class="logs-list">
          {#if runHistory.length === 0}
            <div class="no-logs">
              <Body size="S" textAlign="center">No logs found</Body>
            </div>
          {:else}
            <div class="logs-items">
              {#each runHistory as log, idx}
                <!-- svelte-ignore a11y-click-events-have-key-events -->
                <!-- svelte-ignore a11y-no-static-element-interactions -->
                <div
                  class="log-item"
                  class:selected={selectedLog && selectedLog._id === log._id}
                  on:click={() => onSelectLog(log)}
                >
                  <div class="log-content">
                    <div class="log-main">
                      <div class="log-header">
                        <Body size="S" weight="600">
                          Log #{totalLogs -
                            (($pageInfo.pageNumber - 1) *
                              AUTOMATION_LOG_PAGE_SIZE +
                              idx)}
                        </Body>
                        <div class="log-status">
                          <StatusRenderer value={log.status} />
                        </div>
                      </div>
                      <div class="log-meta">
                        <Body size="XS">
                          {dayjs(log.createdAt).format("MMM DD, YYYY HH:mm:ss")}
                        </Body>
                        {#if log.durationMs !== undefined && log.durationMs !== null}
                          <Body size="XS" class="log-duration">
                            <Icon name="Clock" size="XS" />
                            {formatDuration(log.durationMs)}
                          </Body>
                        {/if}
                        {#if log.attempt !== undefined && log.attempt !== null && log.attempt > 0}
                          <Body size="XS" class="log-attempt">
                            <Icon name="Refresh" size="XS" />
                            Attempt {log.attempt}
                          </Body>
                        {/if}
                      </div>
                    </div>
                  </div>
                </div>
              {/each}
            </div>

            <div class="pagination-wrapper">
              <Pagination
                page={$pageInfo.pageNumber}
                hasPrevPage={$pageInfo.loading ? false : $pageInfo.hasPrevPage}
                hasNextPage={$pageInfo.loading ? false : $pageInfo.hasNextPage}
                goToPrevPage={pageInfo.prevPage}
                goToNextPage={pageInfo.nextPage}
              />
            </div>
          {/if}
        </div>
      {/if}
    </div>
  </Panel>
</div>

<style>
  .container {
    position: fixed;
    right: 0;
    z-index: 99;
    height: calc(100% - 60px);
    display: flex;
    flex-direction: row;
    align-items: stretch;
  }

  .logs-panel-content {
    flex: 1 1 auto;
    overflow-y: auto;
    padding: 10px 15px 10px 15px;
    display: flex;
    flex-direction: column;
    gap: var(--spacing-m);
  }

  .filters {
    display: flex;
    flex-direction: row;
    gap: var(--spacing-m);
  }

  .filter-group {
    flex: 1;
  }

  .plan-info {
    background: var(--spectrum-global-color-gray-75);
    border: 1px solid var(--spectrum-global-color-gray-300);
    border-radius: var(--border-radius-s);
    padding: var(--spacing-m);
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--spacing-m);
  }

  .plan-message {
    display: flex;
    align-items: center;
    gap: var(--spacing-s);
    color: var(--spectrum-global-color-gray-700);
  }

  .logs-list {
    display: flex;
    flex-direction: column;
    gap: var(--spacing-s) var(--spacing-s) 0 var(--spacing-s);
  }

  .logs-items {
    display: flex;
    flex-direction: column;
  }

  .no-logs {
    padding: var(--spacing-xl);
    color: var(--spectrum-global-color-gray-600);
  }

  .log-item {
    border-bottom: 1px solid var(--spectrum-global-color-gray-300);
    padding: var(--spacing-m) var(--spacing-m) var(--spacing-m) var(--spacing-m);
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .log-item:hover {
    background: var(--spectrum-global-color-gray-75);
    border-color: var(--spectrum-global-color-gray-400);
  }

  .log-item.selected {
    background: var(--spectrum-global-color-gray-200);
    border-left: 3px solid var(--spectrum-global-color-blue-600);
  }

  .log-item.selected:hover {
    background: var(--spectrum-global-color-gray-300);
  }

  .log-content {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .log-info {
    display: flex;
    flex-direction: row;
    align-items: center;
    gap: var(--spacing-l);
  }

  .log-info :global(.spectrum-Body:first-child) {
    color: var(--spectrum-global-color-gray-900);
  }

  .pagination-wrapper {
    display: flex;
    justify-content: right;
    padding: var(--spacing-m) 0;
    margin-top: var(--spacing-s);
  }

  .quick-filters {
    display: flex;
    flex-direction: row;
    gap: var(--spacing-m);
  }

  .advanced-filter-toggle {
    display: flex;
    justify-content: flex-start;
  }

  .advanced-filters {
    background: var(--spectrum-global-color-gray-75);
    border: 1px solid var(--spectrum-global-color-gray-300);
    border-radius: var(--border-radius-s);
    padding: var(--spacing-m);
    display: flex;
    flex-direction: column;
    gap: var(--spacing-m);
  }

  .filter-row {
    display: flex;
    flex-direction: row;
    gap: var(--spacing-m);
  }

  .filter-label {
    display: block;
    font-size: var(--spectrum-alias-item-text-size-s);
    color: var(--spectrum-global-color-gray-700);
    margin-bottom: var(--spacing-s);
  }

  .duration-filters {
    display: flex;
    align-items: center;
    gap: var(--spacing-s);
  }

  .separator {
    color: var(--spectrum-global-color-gray-600);
    font-size: var(--spectrum-alias-item-text-size-m);
  }

  .log-main {
    display: flex;
    flex-direction: column;
    gap: var(--spacing-xs);
    flex: 1;
  }

  .log-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--spacing-m);
  }

  .log-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--spacing-s);
    color: var(--spectrum-global-color-gray-600);
  }

  .log-duration,
  .log-attempt {
    display: inline-flex;
    align-items: center;
    gap: var(--spacing-xs);
    padding: var(--spacing-xs) var(--spacing-s);
    background: var(--spectrum-global-color-gray-200);
    border-radius: var(--border-radius-s);
    font-size: 10px;
    line-height: 1.2;
  }

  .log-attempt {
    background: var(--spectrum-global-color-orange-200);
    color: var(--spectrum-global-color-orange-900);
  }

  .log-status {
    flex-shrink: 0;
  }
</style>
