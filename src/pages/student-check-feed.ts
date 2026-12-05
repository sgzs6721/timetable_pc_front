import { getJson } from '../api/biz'
import type { CheckRecord, Named, PayRecord } from './students-model'

export type HistoryGroup = Omit<CheckRecord, 'id'> & { historyGroupKey: string; historyRecordCount: number }
export interface HistorySummary {
  historyGroups: HistoryGroup[]
  throughId?: number
  paymentRecords: PayRecord[]
  coaches: Named[]
  financialDetailsHidden: boolean
}

export function getHistorySummary(studentId: number) {
  return getJson<HistorySummary>('/consumptions/course-history-summary', { studentId })
}

interface PageState {
  rows: CheckRecord[]
  loading: boolean
  error?: 'network' | 'changed'
}

export function createStudentCheckFeed(studentId: number, throughId: number | undefined, total: number, groupKeys?: string) {
  let state: PageState = { rows: [], loading: false }
  const listeners = new Set<() => void>()
  const update = (patch: Partial<PageState>) => {
    state = { ...state, ...patch }
    listeners.forEach((notify) => notify())
  }
  return {
    snapshot: () => state,
    subscribe(notify: () => void) {
      listeners.add(notify)
      return () => { listeners.delete(notify) }
    },
    async load() {
      const loaded = state.rows.length
      if (state.loading || loaded >= total || state.error === 'changed') return
      update({ loading: true, error: undefined })
      try {
        const rows = await getJson<CheckRecord[]>('/consumptions/course-history-page', {
          studentId, throughId, page: 1 + Math.floor(loaded / 20), groupKeys,
        })
        const ids = new Set(state.rows.map((row) => row.id))
        for (const row of rows) ids.add(row.id)
        if (rows.length !== Math.min(20, total - loaded) || ids.size !== loaded + rows.length) {
          update({ loading: false, error: 'changed' })
          return
        }
        update({ rows: [...state.rows, ...rows], loading: false })
      } catch {
        update({ loading: false, error: 'network' })
      }
    },
  }
}
