import { clockText, latestTemplateSchedules, scheduleName, selectTemplateVersions } from './schedule-board-helpers'
import { pickEffectiveTemplateVersion } from './schedule-action-records'
import type { Schedule, ScheduleEditorCell } from './schedule-model'

export interface CellTemplateEcho {
  template: Schedule
  active?: Schedule
  leave?: Schedule
  name: string
  status: 'leave' | 'delete'
  time: string
}

function actionTime(record: Schedule | undefined, status: CellTemplateEcho['status']): string {
  if (status === 'leave' && record?.leaveReason?.trim()) return record.leaveReason.trim()
  const raw = record?.updateTime || record?.createTime || record?.scheduleDate
  if (!raw) return ''
  const time = raw.replace('T', ' ').replace(/-/g, '/').slice(0, 19)
  return `${status === 'leave' ? '请假时间' : '删除时间'}：${time.length === 10 ? time + ' 00:00:00' : time}`
}

export function templateEchoForCell(
  cell: ScheduleEditorCell, start: string, schedules: Schedule[], history: Schedule[],
): CellTemplateEcho | undefined {
  const { day, date } = cell
  const atStart = (row: Schedule) => clockText(row.startTime) === start
  const slot = schedules.filter((row) => atStart(row) && (row.scheduleDate ? row.scheduleDate === date : row.dayOfWeek === day))
  const present = slot.filter((row) => Number(row.uiChangeStatus) !== 3)
  const selected = slot.find((row) => row.id != null && row.id === cell.schedule?.id)
  const active = present.find((row) => row === selected)
    || present.find((row) => Number(row.uiChangeStatus) !== 4 && !(row.scheduleDate && row.effectiveStartDate && row.templateScheduleId === row.id))
    || present.find((row) => Number(row.uiChangeStatus) === 4) || present[0]
  const leave = Number(selected?.uiChangeStatus) === 3 ? selected : slot.find((row) => Number(row.uiChangeStatus) === 3)
  const targetDate = new Date(`${date}T00:00:00`)
  const lessonsAtStart = (rows: Schedule[]) => rows.filter((row) => row.dayOfWeek === day && atStart(row)
    && Number(row.uiChangeStatus) !== 3 && Number(row.uiChangeStatus) !== 4)
  let template: Schedule | undefined
  if (!active && !leave) {
    const latest = lessonsAtStart(latestTemplateSchedules(history))
    template = latest.find((row) => start === cell.start && row.id != null && row.id === cell.missingTemplateId) || latest[0]
  }
  if (!template) {
    const effective = lessonsAtStart(selectTemplateVersions(history, (rows) => pickEffectiveTemplateVersion(rows, targetDate)))
    const original = active || leave
    template = (original && effective.find((row) => scheduleName(row) === scheduleName(original))) || effective[0]
  }
  if (!template?.id || !scheduleName(template)) return
  const occupied = Number(active?.uiChangeStatus) === 4
  if (active && !occupied && !leave && scheduleName(active) === scheduleName(template)) return
  const status = leave && !occupied ? 'leave' : 'delete'
  return { template, active, leave, name: scheduleName(template), status, time: actionTime(leave || active, status) }
}
