import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { ApiError, createApi, type Auth } from '../../api/client'
import { usePolling } from '../../api/usePolling'
import logo from '../../assets/wiheomhae-logo.png'
import { ZoneMap } from './ZoneMap'
import { SceneView } from './SceneView'
import { StagingControls } from './StagingControls'
import { assessmentLabels, peopleLabel } from './verdict'
import { RequestList, type AdminApi } from './RequestList'
import { requestKinds, requestStatuses } from './requestLabels'
import './admin.css'

const assessments: Record<string, string> = assessmentLabels
const closureStatuses: Record<string, string> = {
  UNCONFIRMED: '통제 미확인',
  CLOSED: '입수 통제 중',
  LIFTED: '통제 해제',
}
const seoulTime = new Intl.DateTimeFormat('ko-KR', {
  dateStyle: 'short', timeStyle: 'medium', timeZone: 'Asia/Seoul',
})

function LoadError({ label, retry }: { label: string; retry: () => void }) {
  return <div className="admin-load-error">
    <p role="status">{label} 정보를 갱신하지 못했어요.</p>
    <button type="button" onClick={retry}>{label} 다시 불러오기</button>
  </div>
}

function useZoneDetail(api: AdminApi, zoneId: string | undefined) {
  const load = useCallback((signal?: AbortSignal) => (
    zoneId ? api.zone(zoneId, signal) : Promise.resolve(undefined)
  ), [api, zoneId])
  return usePolling(load)
}

type Panel = 'zone' | 'inbox' | 'duty'

export default function AdminScreen({ auth }: { auth: Auth }) {
  const api = useMemo(() => createApi(auth), [auth])
  const zones = usePolling(api.zones)
  const inbox = usePolling(api.requests)
  const roster = usePolling(api.responders)
  const [selected, setSelected] = useState<string>()
  const [panel, setPanel] = useState<Panel>('zone')
  const [kind, setKind] = useState<keyof typeof requestKinds>('person_in_rip')
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const [seenAlerts, setSeenAlerts] = useState(() => new Set<string>())
  const alertDialog = useRef<HTMLDialogElement>(null)
  const alertHeading = useId()
  const actionLock = useRef(false)

  const zone = zones.data?.zones.find(({ zoneId }) => zoneId === selected) ?? zones.data?.zones[0]
  const detail = useZoneDetail(api, zone?.zoneId)
  const zoneDetail = detail.data?.zoneId === zone?.zoneId ? detail.data : undefined
  const currentZone = zoneDetail ?? zone
  const closure = currentZone?.closure
  const closureAction = closure?.status === 'CLOSED' ? 'LIFT' : 'PUBLISH'
  const observation = currentZone?.observation
  const activeRequests = inbox.data?.requests.filter(({ status }) => status !== 'released')
  const duplicate = activeRequests?.some((request) => request.zoneId === zone?.zoneId && request.kind === kind)
  const instance = zones.data?.instanceId
  const alertRequest = instance ? activeRequests?.find(
    ({ requestId, status }) => status === 'open' && !seenAlerts.has(`${instance}:${requestId}`),
  ) : undefined
  const alertKey = alertRequest ? `${instance}:${alertRequest.requestId}` : undefined

  useEffect(() => {
    const dialog = alertDialog.current
    if (!dialog || dialog.open === Boolean(alertKey)) return
    if (alertKey) dialog.showModal()
    else dialog.close()
  }, [alertKey])

  function dismissAlert() {
    if (!alertKey) return
    alertDialog.current?.close()
    setSeenAlerts((seen) => new Set(seen).add(alertKey))
    setActionError('')
  }

  function selectZone(zoneId: string) {
    setSelected(zoneId)
    setPanel('zone')
  }

  function refresh() {
    zones.refresh()
    detail.refresh()
    inbox.refresh()
    roster.refresh()
  }

  async function perform(action: () => Promise<unknown>, message: string) {
    if (actionLock.current) return false
    actionLock.current = true
    setPending(true)
    setNotice('')
    setActionError('')
    try {
      await action()
      refresh()
      setNotice(message)
      return true
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        refresh()
        setActionError('상태가 바뀌었어요. 최신 정보를 다시 불러오고 있으니 확인한 뒤 다시 시도해 주세요.')
      } else {
        setActionError('처리 결과를 확인하지 못했어요. 새로고침 후 상태를 확인해 주세요.')
        refresh()
      }
      return false
    } finally {
      actionLock.current = false
      setPending(false)
    }
  }

  return <main className="admin-screen">
    <header className="admin-bar">
      <div className="admin-brand">
        <img src={logo} alt="" width="42" height="42" />
        <span>위험해(海)</span>
        <h1>해운대해수욕장 모니터링</h1>
      </div>
      <button type="button" onClick={refresh}>새로고침</button>
    </header>

    <div className="admin-layout">
      <div className="admin-map-column">
        <section className="admin-surface">
          <h2>{zone ? `구역 ${zone.zoneId} 영상` : '구역 영상'}</h2>
          {zoneDetail ? <SceneView api={api} scene={zoneDetail.scene} />
            : <p className="admin-map-message">{zone ? '영상 정보를 불러오는 중이에요.' : '구역을 선택해 주세요.'}</p>}
        </section>
        <ZoneMap zoneId={zone?.zoneId} mapView={zoneDetail?.mapView} loading={Boolean(zone && !zoneDetail && !detail.error)} />
        <section className="admin-card admin-minimap">
          <div className="admin-minimap-head">
            <h2>구역 미니맵</h2>
            {zone ? <span>구역 {zone.zoneId} 선택</span> : null}
          </div>
          {zones.error ? <LoadError label="구역 목록" retry={zones.refresh} /> : null}
          {zones.data ? zones.data.zones.length ? (
            <div className="admin-strip-scroll">
              <div className="admin-strip" role="group" aria-label="구역 선택">
                {zones.data.zones.map((item) => (
                  <button key={item.zoneId} type="button" aria-pressed={item.zoneId === zone?.zoneId}
                    aria-label={`구역 ${item.zoneId} · ${item.assessment ? assessments[item.assessment] ?? item.assessment : '판정 정보 없음'} · ${closureStatuses[item.closure.status] ?? item.closure.status}${item.request ? ` · ${requestStatuses[item.request.status] ?? item.request.status}` : ''}`}
                    data-closed={item.closure.status === 'CLOSED'} onClick={() => selectZone(item.zoneId)}>
                    {item.request ? <span className="admin-request-dot" aria-hidden="true">!</span> : null}
                    <span className="admin-zone-number">{item.zoneId}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : <p className="admin-empty">표시할 구역이 없어요.</p> : !zones.error ? <p className="admin-empty">구역 목록을 불러오는 중이에요.</p> : null}
        </section>
      </div>

      <aside className="admin-card admin-status" aria-label="관리자 상태 카드">
        <div className="admin-card-heading">
          <h2>{zone ? `구역 ${zone.zoneId}` : '해변 구역'}</h2>
          {currentZone ? <span className="admin-badge" data-assessment={currentZone.assessment}>
            {currentZone.assessment ? assessments[currentZone.assessment] ?? currentZone.assessment : '판정 정보 없음'}
          </span> : null}
        </div>
        {currentZone ? <p className="admin-people-verdict">입수객 · {peopleLabel(currentZone.analysis)}</p> : null}
        <div className="admin-switcher" role="group" aria-label="관리 정보">
          <button type="button" aria-pressed={panel === 'zone'} onClick={() => setPanel('zone')}>구역</button>
          <button type="button" aria-pressed={panel === 'inbox'} onClick={() => setPanel('inbox')}>
            호출 {activeRequests?.length ? <span className="admin-count">{activeRequests.length}</span> : null}
          </button>
          <button type="button" aria-pressed={panel === 'duty'} onClick={() => setPanel('duty')}>근무</button>
        </div>
        <p className="admin-feedback" role="status">{notice}</p>
        <p className="admin-feedback admin-failure" role="alert">{alertRequest ? '' : actionError}</p>
        {panel === 'zone' ? (
          <div className="admin-card-body">
            {detail.error ? <LoadError label="구역 상세" retry={detail.refresh} /> : null}
            {zone && currentZone && closure ? <>
              <section className="admin-section">
                <h3>입수 통제</h3>
                <p className={closure.status === 'CLOSED' ? 'admin-restriction' : undefined}>
                  {closure.message ?? closureStatuses[closure.status] ?? closure.status}
                </p>
                {closure.confirmedAt ? <small>변경 시각 <time dateTime={closure.confirmedAt}>{seoulTime.format(new Date(closure.confirmedAt))}</time></small> : null}
                <button type="button" disabled={pending || Boolean(detail.error) || !zoneDetail}
                  onClick={() => void perform(
                    () => api.adminClosure(zone.zoneId, closureAction, closure.version),
                    closureAction === 'LIFT' ? '입수 통제를 해제했어요.' : '입수 통제를 게시했어요.',
                  )}>{closureAction === 'LIFT' ? '통제 해제' : '통제 게시'}</button>
              </section>

              <section className="admin-section">
                <h3>해양 관측</h3>
                {observation && observation.source !== 'UNAVAILABLE' ? <>
                  <p>{observation.source}{observation.observedAt ? <> · <time dateTime={observation.observedAt}>{seoulTime.format(new Date(observation.observedAt))}</time></> : null}</p>
                  <dl className="admin-observations">
                    <div><dt>파고</dt><dd>{observation.waveHeightM == null ? '—' : `${observation.waveHeightM} m`}</dd></div>
                    <div><dt>파주기</dt><dd>{observation.wavePeriodS == null ? '—' : `${observation.wavePeriodS} s`}</dd></div>
                    <div><dt>풍속</dt><dd>{observation.windSpeedMps == null ? '—' : `${observation.windSpeedMps} m/s`}</dd></div>
                  </dl>
                </> : <p className="admin-muted">관측 데이터가 없어요.</p>}
              </section>

              {import.meta.env.VITE_STAGING_CONTROLS === 'true' ? <StagingControls key={zone.zoneId} api={api} zoneId={zone.zoneId} /> : null}

              <section className="admin-section">
                <h3>확인 요청</h3>
                <p>{currentZone.request ? requestStatuses[currentZone.request.status] ?? currentZone.request.status : '진행 중인 요청이 없어요.'}</p>
                {currentZone.request ? <button type="button" onClick={() => setPanel('inbox')}>호출 내역 보기</button> : null}
                <form className="admin-form" onSubmit={async (event) => {
                  event.preventDefault()
                  if (duplicate || pending) return
                  if (await perform(() => api.createRequest(zone.zoneId, kind), '확인 요청을 등록했어요.')) setPanel('inbox')
                }}>
                  <label>요청 유형
                    <select value={kind} onChange={(event) => setKind(event.target.value as typeof kind)}>
                      {Object.entries(requestKinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </label>
                  {duplicate ? <p className="admin-muted">이 유형의 요청이 이미 진행 중이에요.</p> : null}
                  <button className="admin-primary" type="submit" disabled={pending || duplicate}>관리자 요청 등록</button>
                </form>
              </section>
            </> : <p className="admin-empty">{zones.data ? '선택할 구역이 없어요.' : '구역 목록에서 구역을 선택할 수 있어요.'}</p>}
          </div>
        ) : null}
        {panel === 'inbox' ? <div className="admin-card-body">
          {inbox.error ? <LoadError label="호출 내역" retry={inbox.refresh} /> : null}
          {inbox.data ? <RequestList requests={inbox.data.requests} responders={roster.data?.responders}
            pending={pending || Boolean(inbox.error)} api={api} perform={perform} />
            : !inbox.error ? <p className="admin-empty">호출 내역을 불러오는 중이에요.</p> : null}
        </div> : null}
        {panel === 'duty' ? <div className="admin-card-body">
          {roster.error ? <LoadError label="근무 목록" retry={roster.refresh} /> : null}
          {roster.data ? roster.data.responders.length ? <ul className="admin-list" role="list">
            {roster.data.responders.map((responder) => <li key={responder.id} className="admin-duty-row">
              <div>
                <strong>{responder.name}</strong>
                <p className="admin-muted">{responder.zoneId ? `구역 ${responder.zoneId} · ` : ''}{responder.role}</p>
                <p>{responder.onDuty ? '근무 중' : '근무 종료'}</p>
              </div>
              <button type="button" disabled={pending || Boolean(roster.error)}
                aria-label={`${responder.name} ${responder.onDuty ? '근무 종료' : '근무 시작'}`}
                onClick={() => void perform(() => api.duty(responder.id, !responder.onDuty), '근무 상태를 변경했어요.')}>
                {responder.onDuty ? '근무 종료' : '근무 시작'}
              </button>
            </li>)}
          </ul> : <p className="admin-empty">등록된 담당자가 없어요.</p>
            : !roster.error ? <p className="admin-empty">근무 목록을 불러오는 중이에요.</p> : null}
        </div> : null}
      </aside>
    </div>
    <dialog className="admin-card admin-dialog" ref={alertDialog} aria-labelledby={alertHeading}
      onCancel={(event) => {
        event.preventDefault()
        if (!pending) dismissAlert()
      }}>
      <h2 id={alertHeading}>새 확인 요청</h2>
      {alertRequest ? <>
        <p><strong>구역 {alertRequest.zoneId}</strong> · {requestKinds[alertRequest.kind]}</p>
        <p className="admin-muted">{alertRequest.requestId}</p>
        <p className="admin-feedback admin-failure" role="alert">{actionError}</p>
        <div className="admin-dialog-actions">
          <button type="button" onClick={dismissAlert} disabled={pending}>닫기</button>
          <button className="admin-primary" type="button" disabled={pending || Boolean(inbox.error)}
            onClick={async () => {
              if (await perform(() => api.dispatch(alertRequest.requestId, alertRequest.version), '담당자 호출을 요청했어요.')) {
                dismissAlert()
                setSelected(alertRequest.zoneId)
                setPanel('inbox')
              }
            }}>담당자 호출</button>
        </div>
      </> : null}
    </dialog>
  </main>
}
