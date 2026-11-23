import { useState } from 'react'
import { Button, Drawer } from 'antd'
import { StudentDetail } from '../src/pages/student-detail'
import { CheckInCard } from '../src/pages/student-checkins'
import { QuickCheckIn } from '../src/pages/student-quick-checkin'
import { checkInRecords, checkInStudent, checkInPayments, checkInCoaches, checkInGroups } from './parity-fixtures'

export function CheckInPreview() {
  const [rows, setRows] = useState([...checkInRecords])
  const [checkingIn, setCheckingIn] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  return (
    <section className="work-card">
      <Button onClick={() => setHistoryOpen(true)}>预览长历史抽屉</Button>
      <Drawer open={historyOpen} width={680} rootClassName="student-detail-drawer" title="学员详情" onClose={() => setHistoryOpen(false)}>
        {historyOpen && <StudentDetail student={checkInStudent} detailRevision={1} financialHidden={false} coaches={checkInCoaches} groups={checkInGroups} services={[]} campuses={[]} accessOn={false} accessVisible={false} feeItems={[]} orders={[]} parentPaidIds={[]} payOpen={null} setPayOpen={() => {}} manage readOnlyText="" onChanged={async () => {}} onAccess={async () => {}} onLocal={() => {}} onDeleted={() => {}} onCheckIn={() => setCheckingIn(true)} reloadList={() => {}} />}
      </Drawer>
      <CheckInCard student={checkInStudent} card={checkInStudent.cards![0]} rows={rows} payments={checkInPayments} groups={checkInGroups} coaches={checkInCoaches} financialHidden={false} manage onCheckIn={() => setCheckingIn(true)} onChanged={async () => setRows([...checkInRecords])} />
      {checkingIn ? <QuickCheckIn student={checkInStudent} services={[]} coaches={checkInCoaches} groups={checkInGroups} onClose={() => setCheckingIn(false)} onDone={() => setCheckingIn(false)} /> : null}
    </section>
  )
}
