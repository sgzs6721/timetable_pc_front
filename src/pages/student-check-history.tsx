import { Button, Spin } from 'antd'
import { useEffect, useState, type ComponentProps } from 'react'
import { CheckInCard } from './student-checkins'
import type { PayRecord } from './students-model'
import { CardRecordTabs } from './students-domain'
import { getHistorySummary, type HistorySummary } from './student-check-feed'

export function StudentCheckHistory(props: Omit<ComponentProps<typeof CheckInCard>, 'rows' | 'payments' | 'card' | 'onCheckIn' | 'history'> & {
  fullPayments: PayRecord[]
  active: boolean
  focusCardId?: number
  onCardChange: (id?: number) => void
  onCheckIn: (id?: number) => void
}) {
  const [summary, setSummary] = useState<HistorySummary>()
  const [failed, setFailed] = useState(false)
  const [revision, setRevision] = useState(0)
  function refresh() {
    setSummary(undefined)
    setFailed(false)
    setRevision((current) => current + 1)
  }
  useEffect(() => {
    if (!props.active || summary) return
    let current = true
    getHistorySummary(props.student.id).then((data) => { if (current) setSummary(data) })
      .catch(() => { if (current) setFailed(true) })
    return () => { current = false }
  }, [props.active, props.student.id, revision, summary])
  if (!summary) return <div className="student-record-empty" role="status">{failed
    ? <Button onClick={refresh}>加载失败，点击重试</Button> : <Spin aria-label="正在加载打卡总览" />}</div>
  const coaches = new Map(props.coaches.map((coach) => [coach.id, coach]))
  for (const coach of summary.coaches || []) coaches.set(coach.id, { ...coaches.get(coach.id), ...coach })
  // 完整缴费记录带有编辑打卡所需的逐笔剩余课时。
  const fullPayments = new Map(props.fullPayments.map((payment) => [payment.id, payment]))
  const payments = summary.paymentRecords.map((payment) => {
    const fresh = fullPayments.get(payment.id)
    fullPayments.delete(payment.id)
    return fresh ? { ...payment, ...fresh, createTime: payment.createTime || fresh.createTime } : payment
  }).concat([...fullPayments.values()])
  return <div className="student-record-page student-check-history">
    <CardRecordTabs cards={props.student.cards} rows={summary.historyGroups} focusId={props.focusCardId} onCardChange={props.onCardChange}>
      {(groups, card) => <CheckInCard key={card?.id} {...props} card={card} rows={[]} payments={payments}
        coaches={[...coaches.values()]} financialHidden={props.financialHidden || summary.financialDetailsHidden}
        history={{ groups, groupCount: summary.historyGroups.length, throughId: summary.throughId, active: props.active, refresh }}
        onCheckIn={() => props.onCheckIn(card?.id)} />}
    </CardRecordTabs>
  </div>
}
