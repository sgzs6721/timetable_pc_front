import { Button, Spin } from 'antd'
import { useEffect, useMemo, useRef, useSyncExternalStore, type ReactNode } from 'react'
import { createStudentCheckFeed } from './student-check-feed'
import type { CheckRecord } from './students-model'

export function CheckHistoryPages(props: {
  active: boolean; studentId: number; throughId?: number; total: number; groupKeys?: string; refresh: () => void
  children: (rows: CheckRecord[], remaining: number) => ReactNode
}) {
  const { active, studentId, throughId, total, groupKeys } = props
  const feed = useMemo(() => createStudentCheckFeed(studentId, throughId, total, groupKeys), [studentId, throughId, total, groupKeys])
  const state = useSyncExternalStore(feed.subscribe, feed.snapshot)
  const remaining = total - state.rows.length
  const marker = useRef<HTMLDivElement>(null)
  useEffect(() => { if (active) void feed.load() }, [active, feed])
  useEffect(() => {
    const target = marker.current
    if (!active || !target || !remaining || state.loading || state.error || typeof IntersectionObserver === 'undefined') return
    let current = true
    const observer = new IntersectionObserver(([entry]) => {
      if (current && entry.isIntersecting) void feed.load()
    }, { root: target.closest('.ant-drawer-body'), rootMargin: '0px 0px 900px 0px' })
    observer.observe(target)
    return () => { current = false; observer.disconnect() }
  }, [active, feed, remaining, state.loading, state.error])
  return <>
    {(state.rows.length > 0 || !total) && props.children(state.rows, remaining)}
    {remaining > 0 && <div ref={marker} className="student-check-history-footer" role="status">
      {state.error === 'changed' ? <Button onClick={props.refresh}>记录已更新，重新加载</Button>
        : state.loading ? <Spin aria-label="正在加载打卡记录" />
        : <Button onClick={() => void feed.load()}>{state.error ? '加载失败，点击重试' : '加载更多'}</Button>}
    </div>}
  </>
}
