import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { ApiError, createApi, type Auth } from '../../api/client'
import type { InboxRequest, InboxResponse } from '../../api/types'
import { usePolling } from '../../api/usePolling'
import appIcon from './assets/app-192.png'
import radioIcon from './assets/radio.png'
import checkIcon from './assets/ring-check.png'
import locationIcon from './assets/ring-location.png'
import waveIcon from './assets/wave-pin.png'
import './field.css'

type ReleaseDetails = {
  releaseKind?: string | null
  releaseReason?: string | null
}
type Request = InboxRequest & ReleaseDetails
type Action = 'ack' | 'release'

const clock = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

function availableAction(request: Request, responder: string): Action | undefined {
  if (
    request.status === 'dispatched' &&
    request.stageOfRecipient === request.stage &&
    (request.recipientState === 'sent' || request.recipientState === 'received')
  ) return 'ack'
  if (request.status === 'acked' && request.ackedBy === responder) return 'release'
}

function appearance(request: Request, release: ReleaseDetails, action?: Action) {
  if (request.status === 'released') {
    const label = release.releaseKind === 'field_completed' ? '현장 조치 완료'
      : release.releaseKind === 'admin_override' ? '관리자 종료' : '요청 종료'
    return { label, icon: checkIcon }
  }
  if (request.status === 'acked') return { label: '확인 진행 중', icon: locationIcon }
  return { label: action === 'ack' ? '새 요청' : '다른 대응팀에 전달', icon: radioIcon }
}

function requestTitle(request: Request) {
  if (request.kind === 'person_swept') return '현장 확인 필요'
  if (request.kind === 'person_in_rip') return '이안류 구간 확인'
  return '현장 확인 요청'
}

function RequestDetails({ request, label, icon, title, titleId }: {
  request: Request
  label: string
  icon: string
  title?: string
  titleId?: string
}) {
  const timestamp = request.dispatchedAt ? Date.parse(request.dispatchedAt) : NaN
  return (
    <>
      <div className="field-request-head">
        <img src={icon} width="64" height="64" alt="" />
        <div>
          <p className="field-phase">{label}</p>
          <h2 id={titleId}>{title ?? requestTitle(request)}</h2>
          {Number.isFinite(timestamp) && (
            <p className="field-meta"><time dateTime={request.dispatchedAt ?? undefined}>{clock.format(timestamp)}</time></p>
          )}
        </div>
      </div>
      <dl className="field-facts">
        <div><dt>위치</dt><dd>{request.zoneId}구역</dd></div>
        <div><dt>요청 번호</dt><dd>{request.requestId}</dd></div>
      </dl>
      {request.ackedBy && <p className="field-meta">확인 담당 · {request.ackedBy}</p>}
    </>
  )
}

export default function FieldScreen({ auth }: { auth: Auth }) {
  const api = useMemo(() => createApi(auth), [auth])
  const { data, error, refresh } = usePolling(api.inbox, 2500)
  const dialog = useRef<HTMLDialogElement>(null)
  const dialogId = useId()
  const latestInbox = useRef(data)
  const inFlight = useRef<AbortController | null>(null)
  const [pending, setPending] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [selection, setSelection] = useState<{ request: Request; action: Action }>()
  const [blockedSnapshot, setBlockedSnapshot] = useState<InboxResponse | null>(null)
  const [releases, setReleases] = useState<Record<string, ReleaseDetails & {
    version: number
    dispatchedAt: string | null
  }>>({})
  const loadFailed = Boolean(error)
  const responder = data?.responderId ?? ''
  const requests: Request[] = data?.requests ?? []
  const newCount = requests.filter((request) => availableAction(request, responder) === 'ack').length
  const progressCount = requests.filter((request) => request.status === 'acked').length
  const blocked = loadFailed || pending || data === blockedSnapshot
  const selected = selection && requests.find((request) => request.requestId === selection.request.requestId)
  const selectionValid = selected && selected.version === selection.request.version &&
    selected.dispatchedAt === selection.request.dispatchedAt &&
    availableAction(selected, responder) === selection.action

  useEffect(() => () => inFlight.current?.abort(), [])
  useEffect(() => { latestInbox.current = data }, [data])

  useEffect(() => {
    if (!selection || !dialog.current) return
    if (selectionValid && !loadFailed) {
      if (!dialog.current.open) dialog.current.showModal()
    } else if (dialog.current.open) {
      dialog.current.close()
    }
  }, [selection, selectionValid, loadFailed])

  async function submit() {
    if (!selection || !selectionValid || blocked || inFlight.current) return
    const { request, action } = selection
    const controller = new AbortController()
    inFlight.current = controller
    setPending(true)
    setFeedback('')
    dialog.current?.close()
    setSelection(undefined)
    try {
      const result = await api[action](request.requestId, request.version, controller.signal)
      if (controller.signal.aborted) return
      if (result.status === 'released') {
        const { releaseKind, releaseReason, version, dispatchedAt } = result
        setReleases((previous) => ({
          ...previous,
          [request.requestId]: { releaseKind, releaseReason, version, dispatchedAt },
        }))
      }
      setFeedback(action === 'release' ? '조치 완료를 기록했어요.'
        : result.ackedBy === responder ? '확인을 시작했어요.' : '다른 담당자가 확인을 시작했어요.')
    } catch (cause) {
      if (controller.signal.aborted) return
      const conflict = cause instanceof ApiError && cause.status === 409
      setFeedback(conflict ? '요청 상태가 바뀌었어요. 최신 요청을 확인해 주세요.'
        : '처리 결과를 확인하지 못했어요. 최신 요청을 확인해 주세요.')
    } finally {
      inFlight.current = null
      if (!controller.signal.aborted) {
        setBlockedSnapshot(latestInbox.current)
        setPending(false)
        void refresh()
      }
    }
  }

  return (
    <main className="field-screen">
      <h1>현장 요청 기록</h1>
      <dl className="field-stats">
        <div><dt>새 요청</dt><dd>{data ? `${newCount}건` : '—'}</dd></div>
        <div><dt>확인 중</dt><dd>{data ? `${progressCount}건` : '—'}</dd></div>
      </dl>
      <p className="field-feedback" role="status">{feedback}</p>
      {loadFailed && (
        <div className="field-waiting">
          <p role="alert">요청 목록을 불러오지 못했어요.</p>
          <button className="field-secondary" type="button" onClick={() => void refresh()}>다시 불러오기</button>
        </div>
      )}
      {!loadFailed && requests.length === 0 && (
        <div className="field-waiting">
          <img src={waveIcon} width="64" height="64" alt="" />
          <p>{data ? '받은 요청이 없어요' : '현장 요청을 불러오는 중이에요'}</p>
        </div>
      )}
      {requests.length > 0 && (
        <ul role="list" className="field-requests">
          {requests.slice().reverse().map((request) => {
            const action = availableAction(request, responder)
            const stored = releases[request.requestId]
            const release = !request.releaseKind && stored?.version === request.version &&
              stored.dispatchedAt === request.dispatchedAt ? stored : request
            return (
              <li key={request.requestId} className="field-request" data-status={request.status} data-action={action}>
                <RequestDetails request={request} {...appearance(request, release, action)} />
                {release.releaseKind === 'admin_override' && release.releaseReason && (
                  <p className="field-meta">종료 사유 · {release.releaseReason}</p>
                )}
                {action && (
                  <button type="button" aria-haspopup="dialog" aria-disabled={blocked}
                    onClick={(event) => {
                      if (blocked || inFlight.current || dialog.current?.open) return
                      event.currentTarget.focus()
                      setSelection({ request, action })
                    }}>
                    {action === 'ack' ? '요청 보기' : '조치 완료'}
                    <span className="field-visually-hidden"> · {request.zoneId}구역 {request.requestId}</span>
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {responder && (
        <section className="field-responder">
          <img src={appIcon} width="42" height="42" alt="" />
          <div><p className="field-meta">현장 대응 단말</p><h2>{responder}</h2></div>
        </section>
      )}
      <dialog ref={dialog} aria-labelledby={dialogId}
        onClose={() => {
          if (selection && !selectionValid && !loadFailed) {
            setFeedback('요청 상태가 바뀌었어요. 최신 요청을 확인해 주세요.')
          }
          setSelection(undefined)
        }}>
        {selection && (
          <>
            <RequestDetails request={selection.request}
              {...appearance(selection.request, {}, selection.action)}
              titleId={dialogId}
              title={selection.action === 'release' ? '현장 조치를 완료했나요?' : undefined} />
            <div className="field-dialog-actions">
              <button className="field-secondary" type="button" autoFocus
                onClick={() => dialog.current?.close()}>닫기</button>
              <button type="button" disabled={blocked || !selectionValid} onClick={() => void submit()}>
                {selection.action === 'ack' ? '확인 시작' : '조치 완료'}
              </button>
            </div>
          </>
        )}
      </dialog>
    </main>
  )
}
