import { getJson } from '../api/biz'
import type { CheckRecord, PayRecord } from './students-model'

type Action = 'first' | 'next' | 'overview'
interface WindowResult {
  consumptions?: CheckRecord[]
  nextBeforeId?: number | null
  financialDetailsHidden?: boolean
  paymentRecords?: PayRecord[]
}

interface HistoryState {
  mode: 'initial' | 'recent' | 'complete'
  rows: CheckRecord[]
  payments: PayRecord[]
  hidden: boolean
  cursor?: number | null
  busy?: Action
  failed?: Action
}

export function createStudentCheckFeed(studentId: number) {
  let state: HistoryState = { mode: 'initial', rows: [], payments: [], hidden: true }
  let version = 0
  const listeners = new Set<() => void>()
  const update = (next: HistoryState) => {
    state = next
    listeners.forEach((notify) => notify())
  }
  return {
    snapshot: () => state,
    subscribe(notify: () => void) {
      listeners.add(notify)
      return () => { listeners.delete(notify) }
    },
    async load(action: Action) {
      if (state.busy && !(action === 'overview' && state.busy === 'next')) return
      if (action === 'next' && (state.mode !== 'recent' || !state.cursor)) return
      if (action === 'first' && state.mode !== 'initial') return
      const current = ++version
      update({ ...state, busy: action, failed: undefined })
      try {
        const result = await getJson<WindowResult>(action === 'overview' ? '/consumptions/course-tab-bootstrap' : '/consumptions/course-history-window',
          action === 'next' ? { studentId, beforeId: state.cursor } : { studentId })
        if (current !== version) return
        const rows = result.consumptions || []
        update({
          mode: action === 'overview' || (action === 'first' && !result.nextBeforeId) ? 'complete' : 'recent',
          rows: action === 'next' ? state.rows.concat(rows) : rows,
          payments: result.paymentRecords || [], cursor: result.nextBeforeId,
          hidden: result.financialDetailsHidden === true || (action === 'next' && state.hidden),
        })
      } catch {
        if (current === version) update({ ...state, busy: undefined, failed: action })
      }
    },
  }
}
