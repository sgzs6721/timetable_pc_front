import { Button, Space, Spin } from 'antd'
import { memo, useEffect, useMemo, useRef, useSyncExternalStore, type ComponentProps } from 'react'
import { CheckInPanel, checkInCoachIdentity, checkInMeta, checkInRemark, checkInService, checkInSkipsTeacherHours, formatCheckInTime } from './student-checkins'
import { SkipTeacherHoursTag } from './checkin-teacher-hours'
import { createStudentCheckFeed } from './student-check-feed'
import type { CheckRecord, Named } from './students-model'

const HistoryRow = memo(function HistoryRow({ row, hidden, coaches }: { row: CheckRecord; hidden: boolean; coaches: Named[] }) {
  const coach = checkInCoachIdentity(row, coaches)
  const service = checkInService(row)
  const remark = checkInRemark(row)
  const created = formatCheckInTime(row.createTime)
  return <article>
    <header>
      <strong>{service ? row.courseTypeLabel || row.courseName || '服务消费' : row.courseName || row.courseTypeLabel || '课程'}</strong>
      {!service && (checkInSkipsTeacherHours(row, coaches) ? <SkipTeacherHoursTag /> : <span className={coach.inactive ? 'is-inactive' : undefined}>{coach.name}</span>)}
    </header>
    <p>{checkInMeta(row, hidden)}</p>
    {created && <p>打卡时间：{created}</p>}
    {remark && <p>备注：{remark}</p>}
  </article>
})

export function StudentCheckHistory({ active, fullHistory, onOverview, onComplete, ...props }: Omit<ComponentProps<typeof CheckInPanel>, 'rows'> & {
  active: boolean; fullHistory: boolean; onOverview: () => void; onComplete: () => void
}) {
  const feed = useMemo(() => createStudentCheckFeed(props.student.id), [props.student.id])
  const state = useSyncExternalStore(feed.subscribe, feed.snapshot)
  const marker = useRef<HTMLDivElement>(null)
  useEffect(() => { if (active && state.mode === 'complete') onComplete() }, [active, state.mode, onComplete])
  useEffect(() => { if (active && feed.snapshot().mode === 'initial' && !feed.snapshot().failed) void feed.load(fullHistory ? 'overview' : 'first') }, [active, feed, fullHistory])
  useEffect(() => {
    const target = marker.current
    if (!active || !target || !state.cursor || state.busy || state.failed || typeof IntersectionObserver === 'undefined') return
    let observing = true
    const observer = new IntersectionObserver(([entry]) => {
      if (observing && entry.isIntersecting) void feed.load('next')
    }, { root: target.closest('.ant-drawer-body'), rootMargin: '0px 0px 900px 0px' })
    observer.observe(target)
    return () => { observing = false; observer.disconnect() }
  }, [active, feed, state.cursor, state.busy, state.failed])

  const hidden = props.financialHidden || state.hidden
  const payments = useMemo(() => {
    const fresh = new Map(props.payments.map((payment) => [payment.id, payment]))
    return [...state.payments.map((item) => {
      const latest = fresh.get(item.id)
      fresh.delete(item.id)
      return latest ? { ...item, remainingHours: latest.remainingHours ?? item.remainingHours, createTime: item.createTime || latest.createTime } : item
    }), ...fresh.values()]
  }, [state.payments, props.payments])
  if (state.mode === 'complete') return <CheckInPanel {...props} rows={state.rows} payments={payments} financialHidden={hidden} />
  const retry = state.failed
  const error = retry && <Button onClick={() => void feed.load(retry)}>加载失败，点击重试</Button>
  if (state.mode === 'initial') return <div className="student-record-empty" role="status">{error || <Spin aria-label="正在加载打卡记录" />}</div>
  return <div className="student-record-page student-check-history">
    <section className="student-record-summary student-check-summary"><header>
      <div><span className="student-record-summary-name">{props.student.name}</span><h3>全部卡 · 打卡明细</h3></div>
      <Space><Button loading={state.busy === 'overview'} onClick={() => { onOverview(); void feed.load('overview') }}>{props.manage ? '统计与管理' : '统计与筛选'}</Button>
        {props.manage && <Button type="primary" onClick={() => props.onCheckIn(props.focusCardId)}>打卡</Button>}</Space>
    </header></section>
    <div className="check-timeline student-check-list">{state.rows.map((row) => <HistoryRow key={row.id} row={row} coaches={props.coaches} hidden={hidden} />)}</div>
    <div ref={marker} className="student-check-history-footer" role="status">{error || (state.busy === 'next' ? '正在加载…' : state.cursor ?
      (typeof IntersectionObserver === 'undefined' ? <Button onClick={() => void feed.load('next')}>加载更多</Button> : '向下滚动查看更多') : '已显示全部记录')}</div>
  </div>
}
