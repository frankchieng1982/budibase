import { describe, it, vi, expect, beforeEach } from "vitest"
import { writable } from "svelte/store"
import { automationStore } from "../automations"
import { type AutomationBlockRef } from "@/types/automations"
import { nestedLoopBranchAutomation } from "@/test/automationFixtures"
import { AutomationStatus } from "@budibase/types"

const mockGetAutomationLogs = vi.fn().mockResolvedValue({
  data: [],
  hasNextPage: false,
  nextPage: undefined,
  totalLogs: 0,
  totalRows: 0,
})

vi.mock("@/stores/builder", () => {
  return {
    appStore: writable({}),
    deploymentStore: writable({}),
    permissions: writable({}),
    tables: writable({ list: [] }),
    workspaceDeploymentStore: writable({ automations: {} }),
  }
})

vi.mock("@/api", () => {
  return {
    API: {
      getAutomationLogs: mockGetAutomationLogs,
    },
  }
})

interface TestBlockRef extends AutomationBlockRef {
  isLoopV2Child?: boolean
}

describe("automation store", () => {
  beforeEach(() => {
    mockGetAutomationLogs.mockClear()
  })

  describe("traverse and path steps", () => {
    it("traverses branch steps inside Loop V2 subflows", () => {
      const { automation } = nestedLoopBranchAutomation()
      const blockRefs: Record<string, TestBlockRef> = {}

      automationStore.actions.traverse(blockRefs, automation)

      expect(blockRefs.branch.pathTo).toEqual([
        {
          stepIdx: 1,
          id: "loop",
        },
        {
          loopStepId: "loop",
          stepIdx: 0,
          id: "branch",
        },
      ])
      expect(blockRefs.branch.isLoopV2Child).toEqual(true)
      expect(blockRefs["branch-child"].pathTo).toEqual([
        {
          stepIdx: 1,
          id: "loop",
        },
        {
          loopStepId: "loop",
          stepIdx: 0,
          id: "branch",
        },
        {
          branchIdx: 0,
          loopStepId: "loop",
          stepIdx: 0,
          id: "branch-child",
        },
      ])
      expect(blockRefs["branch-child"].isLoopV2Child).toEqual(true)
    })

    it("resolves path steps through a Loop V2 branch child", () => {
      const { automation } = nestedLoopBranchAutomation()
      const blockRefs: Record<string, TestBlockRef> = {}
      automationStore.actions.traverse(blockRefs, automation)

      const pathSteps = automationStore.actions.getPathSteps(
        blockRefs["branch-child"].pathTo,
        automation
      )

      expect(pathSteps.map(step => step.id)).toEqual([
        "trigger",
        "loop",
        "branch",
        "branch-child",
      ])
    })
  })

  describe("getLogs API parameter passing", () => {
    it("should pass status to API", async () => {
      await automationStore.actions.getLogs({
        automationId: "au_test_123",
        status: AutomationStatus.ERROR,
      })

      expect(mockGetAutomationLogs).toHaveBeenCalledWith({
        automationId: "au_test_123",
        status: AutomationStatus.ERROR,
      })
    })

    it("should pass statuses array to API", async () => {
      const failureStatuses = [
        AutomationStatus.ERROR,
        AutomationStatus.STOPPED_ERROR,
        AutomationStatus.TIMED_OUT,
      ]

      await automationStore.actions.getLogs({
        statuses: failureStatuses,
      })

      expect(mockGetAutomationLogs).toHaveBeenCalledWith({
        statuses: failureStatuses,
      })
    })

    it("should pass duration filters to API", async () => {
      await automationStore.actions.getLogs({
        durationGte: 1000,
        durationLte: 5000,
      })

      expect(mockGetAutomationLogs).toHaveBeenCalledWith({
        durationGte: 1000,
        durationLte: 5000,
      })
    })

    it("should pass attempt filters to API", async () => {
      await automationStore.actions.getLogs({
        attemptGte: 1,
        attemptLte: 5,
      })

      expect(mockGetAutomationLogs).toHaveBeenCalledWith({
        attemptGte: 1,
        attemptLte: 5,
      })
    })

    it("should pass page for pagination", async () => {
      const nextPageKey = "some_page_key"
      await automationStore.actions.getLogs({
        page: nextPageKey,
      })

      expect(mockGetAutomationLogs).toHaveBeenCalledWith({
        page: nextPageKey,
      })
    })

    it("should pass all combined filter parameters", async () => {
      const testParams = {
        automationId: "au_test_123",
        statuses: [AutomationStatus.ERROR, AutomationStatus.STOPPED_ERROR],
        durationGte: 1000,
        durationLte: 10000,
        attemptGte: 1,
        page: "page_key_abc",
      }

      await automationStore.actions.getLogs(testParams)

      expect(mockGetAutomationLogs).toHaveBeenCalledWith(
        expect.objectContaining(testParams)
      )
    })

    it("should call API.post for log search (existing behavior)", async () => {
      await automationStore.actions.getLogs({
        automationId: "au_test",
      })

      expect(mockGetAutomationLogs).toHaveBeenCalledTimes(1)
    })
  })
})
