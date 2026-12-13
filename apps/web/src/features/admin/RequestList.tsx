import { useId, useState } from 'react'
import type { createApi } from '../../api/client'
import type { PatrolRequest, Responder } from '../../api/types'
import { requestKinds, requestStatuses } from './requestLabels'

export type AdminApi = ReturnType<typeof createApi>
type Perform = (action: () => Promise<unknown>, message: string) => Promise<boolean>

const recipientStatuses = {
  queued: '대기',
  sent: '전송됨',
  received: '수신함',
  acked: '확인함',
}

const dateTime = new Intl.DateTimeFormat('ko-KR', {
  dateStyle: 'short', timeStyle: 'medium', timeZone: 'Asia/Seoul',
})
const actors: Record<string, string> = { admin: '관리자', system: '시스템' }

function RequestTime({ value }: { value: string }) {
  return <time dateTime={value}>{dateTime.format(new Date(value))}</time>
}

function RequestItem({ request, responders, pending, api, perform }: {
  request: PatrolRequest
  responders: Map<string, string>
  pending: boolean
  api: AdminApi
  perform: Perform
}) {
  const [reason, setReason] = useState('')
  const reasonId = useId()
  const source = request.events.find(({ from, to }) => from === null && to === 'open')?.actor
  const actorName = (actor: string) => actors[actor] ?? responders.get(actor) ?? actor
  const reasonValid = Boolean(reason.trim()) && !/[\p{C}\p{Zl}\p{Zp}]/u.test(reason)

  return <li className="admin-request">
    <div className="admin-request-heading">
      <strong>구역 {request.zoneId} · {requestKinds[request.kind]}</strong>
      <span className="admin-badge" data-request={request.status}>{requestStatuses[request.status]}</span>
    </div>
    <p className="admin-muted">{request.requestId} · 출처 {source ? actorName(source) : '미기록'} · <RequestTime value={request.createdAt} /></p>
    {request.stage > 0 ? <p className="admin-muted">
      {request.stage}단계{request.escalationExhausted ? ' · 마지막 단계까지 미확인' : ''}
      {request.stageDeadlineAt ? <> · 응답 기한 <RequestTime value={request.stageDeadlineAt} /></> : null}
    </p> : null}
    {request.ackedBy ? <p>확인 담당자 {actorName(request.ackedBy)}</p> : null}
    {request.releaseKind ? <p>
      {request.releaseKind === 'admin_override' ? '관리자 강제 종료' : '현장 조치 완료'}
      {request.releasedBy ? ` · ${actorName(request.releasedBy)}` : ''}
      {request.releaseReason ? ` · ${request.releaseReason}` : ''}
    </p> : null}
    {request.recipients.length ? <ul className="admin-recipient-list" role="list" aria-label="수신 상태">
      {request.recipients.map((recipient) => <li key={recipient.responderId} data-recipient={recipient.state}>
        {actorName(recipient.responderId)} · {recipient.role} · {recipientStatuses[recipient.state]}
      </li>)}
    </ul> : <p className="admin-muted">기록된 수신자가 없어요.</p>}
    {request.status === 'open' ? <button className="admin-primary" type="button" disabled={pending}
      onClick={() => void perform(() => api.dispatch(request.requestId, request.version), '담당자 호출을 요청했어요.')}>
      담당자 호출
    </button> : null}
    {request.status !== 'released' ? <details>
      <summary>관리자 강제 종료</summary>
      <form className="admin-form" onSubmit={async (event) => {
        event.preventDefault()
        if (!reasonValid || pending) return
        if (await perform(() => api.adminRelease(request.requestId, request.version, reason.trim()), '요청을 강제 종료했어요.')) setReason('')
      }}>
        <label htmlFor={reasonId}>종료 사유</label>
        <input id={reasonId} value={reason} onChange={(event) => setReason(event.target.value)} maxLength={200} required />
        <button className="admin-danger" type="submit" disabled={pending || !reasonValid}>요청 강제 종료</button>
      </form>
    </details> : null}
    <details>
      <summary>처리 이력</summary>
      {request.events.length ? <ol className="admin-log">
        {request.events.map((event, index) => <li key={index}>
          <RequestTime value={event.at} /> · {actorName(event.actor)} · {requestStatuses[event.to] ?? event.to}
          {event.stage > 0 ? ` · ${event.stage}단계` : ''}
          {event.reason ? ` · ${event.reason}` : event.note ? ` · ${event.note}` : ''}
        </li>)}
      </ol> : <p className="admin-muted">기록된 이력이 없어요.</p>}
    </details>
  </li>
}

export function RequestList({ requests, responders = [], pending, api, perform }: {
  requests: PatrolRequest[]
  responders?: Responder[]
  pending: boolean
  api: AdminApi
  perform: Perform
}) {
  const names = new Map(responders.map(({ id, name }) => [id, name]))
  const open = requests.filter(({ status }) => status !== 'released').reverse()
  const released = requests.filter(({ status }) => status === 'released').reverse()
  return <>
    <section className="admin-section">
      <h3>진행 중</h3>
      {open.length ? <ul className="admin-list" role="list">
        {open.map((request) => <RequestItem key={request.requestId} request={request} responders={names} pending={pending} api={api} perform={perform} />)}
      </ul> : <p className="admin-muted">진행 중인 요청이 없어요.</p>}
    </section>
    <section className="admin-section">
      <h3>종료 내역</h3>
      {released.length ? <ul className="admin-list" role="list">
        {released.map((request) => <RequestItem key={request.requestId} request={request} responders={names} pending={pending} api={api} perform={perform} />)}
      </ul> : <p className="admin-muted">종료된 요청이 없어요.</p>}
    </section>
  </>
}
