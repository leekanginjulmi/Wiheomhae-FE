import { useEffect, useState } from 'react'
import type { Api } from '../../api/client'
import type { Scene } from '../../api/types'

const seoulTime = new Intl.DateTimeFormat('ko-KR', {
  dateStyle: 'short', timeStyle: 'medium', timeZone: 'Asia/Seoul',
})
const percent = new Intl.NumberFormat('ko-KR', { style: 'percent', maximumFractionDigits: 1 })

type MediaProps = { scene: Scene; filename: string; loadMedia: Api['sceneMedia'] }
type ImageState = { status: 'ready'; url: string } | { status: 'error' }

function SceneImage({ scene, filename, loadMedia }: MediaProps) {
  const [image, setImage] = useState<ImageState>()
  const [attempt, setAttempt] = useState(0)
  const [decoded, setDecoded] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    let url: string | undefined
    void loadMedia(filename, controller.signal).then((blob) => {
      if (controller.signal.aborted) return
      url = URL.createObjectURL(blob)
      setImage({ status: 'ready', url })
    }).catch(() => {
      if (!controller.signal.aborted) setImage({ status: 'error' })
    })
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [filename, loadMedia, attempt])

  if (image?.status === 'error') {
    return <div className="admin-load-error">
      <p role="status">장면 이미지를 불러오지 못했어요.</p>
      <button type="button" onClick={() => {
        setImage(undefined)
        setDecoded(false)
        setAttempt((value) => value + 1)
      }}>이미지 다시 불러오기</button>
    </div>
  }

  if (!image) return <p role="status">장면 이미지를 불러오는 중이에요.</p>

  return <div className="admin-scene-frame">
    <img
      src={image.url}
      alt={`${scene.cameraId} 카메라 촬영 장면`}
      onLoad={() => setDecoded(true)}
      onError={() => setImage({ status: 'error' })}
    />
    {decoded ? scene.rip.detections.map(({ bbox: [x1, y1, x2, y2], score }, index) => (
      <div
        className="admin-scene-box"
        key={index}
        style={{
          left: `${x1 * 100}%`,
          top: `${y1 * 100}%`,
          width: `${(x2 - x1) * 100}%`,
          height: `${(y2 - y1) * 100}%`,
        }}
      >
        <span>이안류 {score === null ? '신뢰도 미제공' : percent.format(score)}</span>
      </div>
    )) : null}
  </div>
}

export function ZoneScene({ scene, loadMedia }: { scene: Scene | null; loadMedia: Api['sceneMedia'] }) {
  const captured = scene?.capturedAt ? new Date(scene.capturedAt) : undefined
  return <section className="admin-section">
    <h3>이안류 탐지</h3>
    {scene ? <>
      <p>
        {scene.cameraId} · {scene.inputMode === 'ARCHIVE' ? '보관 자료' : '시나리오'}
        {' · '}
        {captured && Number.isFinite(captured.getTime())
          ? <time dateTime={scene.capturedAt ?? undefined}>{seoulTime.format(captured)}</time>
          : '촬영 시각 미제공'}
      </p>
      {scene.mediaPath
        ? <SceneImage key={JSON.stringify([scene.sceneId, scene.mediaPath])} scene={scene} filename={scene.mediaPath} loadMedia={loadMedia} />
        : <p>장면 이미지가 제공되지 않았어요.</p>}
      <p>
        {scene.rip.source === 'UNAVAILABLE' ? '이안류 판독 불가'
          : `${scene.rip.source === 'SIMULATED' ? '모의 탐지' : '모델 탐지'} · ${
              scene.rip.detections.length ? `박스 ${scene.rip.detections.length}개` : '탐지 없음'
            }`}
      </p>
    </> : <p>선택한 구역에 장면이 없어요.</p>}
  </section>
}
