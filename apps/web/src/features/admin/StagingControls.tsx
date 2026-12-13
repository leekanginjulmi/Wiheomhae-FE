import { useEffect, useState } from 'react'
import { ApiError, type Api } from '../../api/client'
import { usePolling } from '../../api/usePolling'
import type { SceneSummary } from '../../api/types'

// 스테이징 전용: 장면 선택·재생은 BE의 공유 상태(모든 관제 화면, 자동 요청 규칙)를 바꾼다.
// 빌드 시 VITE_STAGING_CONTROLS=true 일 때만 App에서 렌더링한다.
export function StagingControls({ api, zoneId }: { api: Api; zoneId?: string }) {
  const playbacks = usePolling(api.playbacks)
  const [sceneId, setSceneId] = useState('')
  // null이면 목록을 못 받은 것(PR #82 미배포 BE 등)이라 직접 입력으로 대체한다.
  const [scenes, setScenes] = useState<SceneSummary[] | null>(null)
  const [message, setMessage] = useState('')
  const playback = playbacks.data?.playbacks.find((item) => item.zoneId === zoneId)

  useEffect(() => {
    const controller = new AbortController()
    api.scenes(controller.signal).then((res) => setScenes(res.scenes), () => {})
    return () => controller.abort()
  }, [api])

  async function run(action: () => Promise<unknown>, done: string) {
    try {
      await action()
      setMessage(done)
      playbacks.refresh()
    } catch (error) {
      setMessage(error instanceof ApiError ? `${error.code}: ${error.message}` : '요청에 실패했어요.')
    }
  }

  return <section className="admin-section" aria-label="스테이징 장면 제어">
    <h3>스테이징 장면 제어</h3>
    <p className="admin-muted">공유 상태가 바뀌어요. 선택·재생하면 모든 관제 화면과 자동 요청 규칙에 반영돼요.</p>
    {playback ? <p>{playback.running ? `재생 중 · ${(playback.frameIndex ?? 0) + 1}/${playback.frames}프레임` : `정지 · ${playback.frames}프레임`}</p>
      : <p className="admin-muted">이 구역에는 재생 목록이 없어요.</p>}
    <div className="admin-dialog-actions">
      <button type="button" disabled={!playback} onClick={() => zoneId && void run(() => api.controlPlayback(zoneId, 'start', true), '재생을 시작했어요.')}>재생 시작</button>
      <button type="button" disabled={!playback?.running} onClick={() => zoneId && void run(() => api.controlPlayback(zoneId, 'stop', true), '재생을 멈췄어요.')}>재생 정지</button>
    </div>
    <form className="admin-form" onSubmit={(event) => {
      event.preventDefault()
      if (sceneId.trim()) void run(() => api.selectScene(sceneId.trim()), '장면을 선택했어요.')
    }}>
      {scenes ? <label>장면<select value={sceneId} onChange={(event) => setSceneId(event.target.value)}>
        <option value="">장면을 고르세요</option>
        {scenes.filter((scene) => scene.zoneId === zoneId).map((scene) => <option key={scene.sceneId} value={scene.sceneId}>{scene.sceneId}</option>)}
      </select></label>
        : <label>장면 ID<input value={sceneId} onChange={(event) => setSceneId(event.target.value)} /></label>}
      <button type="submit" disabled={!sceneId.trim()}>장면 선택</button>
    </form>
    <p role="status">{message}</p>
  </section>
}
