import { useEffect, useState } from 'react'
import type { Api } from '../../api/client'
import type { Scene } from '../../api/types'

type Box = [number, number, number, number]
const valid = (b: Box) => b.every(Number.isFinite) && b[2] > b[0] && b[3] > b[1]

// 오버레이는 미디어 요소와 같은 크기의 래퍼에 0~1 viewBox로 그려서, 리사이즈·여백과 무관하게 박스가 어긋나지 않는다.
export function SceneView({ api, scene }: { api: Api; scene: Scene | null | undefined }) {
  const name = scene?.mediaPath
  const [media, setMedia] = useState<{ name: string; url: string; video: boolean } | null>(null)
  const [failed, setFailed] = useState<string>()

  useEffect(() => {
    if (!name) return
    const abort = new AbortController()
    let url: string | undefined
    api.media(name, abort.signal).then((blob) => {
      url = URL.createObjectURL(blob)
      setFailed(undefined)
      setMedia({ name, url, video: blob.type.startsWith('video/') })
    }, () => { if (!abort.signal.aborted) setFailed(name) })
    return () => { abort.abort(); if (url) URL.revokeObjectURL(url) }
  }, [api, name])

  if (!scene) return <p className="admin-map-message">이 구역에 표시할 장면이 없어요.</p>
  if (!name) return <p className="admin-map-message">장면에 영상이 없어요.</p>
  if (failed === name) return <p className="admin-map-message" role="status">영상을 불러오지 못했어요.</p>
  if (media?.name !== name) return <p className="admin-map-message">영상을 불러오는 중이에요.</p>

  const rip = scene.rip.detections.filter(({ bbox }) => valid(bbox))
  const people = scene.people.detections.filter(({ bbox }) => valid(bbox))
  return <figure className="admin-scene">
    <div className="admin-scene-frame">
      {media.video
        ? <video src={media.url} autoPlay loop muted playsInline aria-label="구역 영상" />
        : <img src={media.url} alt="구역 영상 프레임" />}
      <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true" data-testid="scene-overlay">
        {rip.map(({ bbox: [x1, y1, x2, y2] }, i) => <rect key={`r${i}`} className="admin-box-rip"
          x={x1} y={y1} width={x2 - x1} height={y2 - y1} vectorEffect="non-scaling-stroke" />)}
        {people.map(({ bbox: [x1, y1, x2, y2] }, i) => <rect key={`p${i}`} className="admin-box-person"
          x={x1} y={y1} width={x2 - x1} height={y2 - y1} vectorEffect="non-scaling-stroke" />)}
      </svg>
    </div>
    <figcaption>
      <span><i className="admin-map-rip" />이안류 탐지 {rip.length}건</span>
      <span><i className="admin-map-person" />입수객 박스 {people.length}건</span>
    </figcaption>
  </figure>
}
