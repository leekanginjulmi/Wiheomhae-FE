import type { MapPoint, MapView } from '../../api/types'

function isPoint(point: MapPoint | null): point is MapPoint {
  return point !== null && Number.isFinite(point.x) && Number.isFinite(point.y)
}

function Coordinates({ mapView }: { mapView: MapView }) {
  const people = mapView.people.flatMap((point, index) => isPoint(point) ? [{ point, index }] : [])
  const rip = mapView.rip.flatMap((corners, index) =>
    corners?.every(isPoint) ? [{ corners, index }] : [],
  )
  const points = [...people.map(({ point }) => point), ...rip.flatMap(({ corners }) => corners)]
  if (points.length === 0) {
    return <p className="admin-map-message">표시할 보정 좌표가 없어요.</p>
  }
  let left = points[0].x
  let right = left
  let bottom = points[0].y
  let top = bottom
  for (const { x, y } of points) {
    left = Math.min(left, x)
    right = Math.max(right, x)
    bottom = Math.min(bottom, y)
    top = Math.max(top, y)
  }
  const span = Math.max(right - left, top - bottom, 1)
  const pad = span * 0.12
  const unit = mapView.unit
  const formatPoint = ({ x, y }: MapPoint) => `(${x}, ${y}) ${unit}`

  return <figure className="admin-coordinate-map">
    <figcaption>
      <span><i className="admin-map-person" />입수객 위치</span>
      <span><i className="admin-map-rip" />이안류 탐지 영역</span>
      <span>구역 기준 좌표 · {unit}</span>
    </figcaption>
    <svg aria-hidden="true" viewBox={`${left - pad} ${-top - pad} ${right - left + pad * 2} ${top - bottom + pad * 2}`}>
      {rip.map(({ corners, index }) => <polygon key={index}
        points={corners.map(({ x, y }) => `${x},${-y}`).join(' ')}
        className="admin-map-detection" />)}
      {people.map(({ point, index }) => <circle key={index} cx={point.x} cy={-point.y}
        r={span * 0.012} className="admin-map-point" />)}
    </svg>
    <details>
      <summary>좌표 보기</summary>
      <ul>
        {mapView.people.map((point, index) => <li key={`person-${index}`}>
          입수객 {index + 1} · {isPoint(point) ? formatPoint(point) : '좌표 없음'}
        </li>)}
        {mapView.rip.map((corners, index) => <li key={`rip-${index}`}>
          이안류 탐지 영역 {index + 1} · {corners?.every(isPoint) ? corners.map(formatPoint).join(' · ') : '좌표 없음'}
        </li>)}
      </ul>
    </details>
  </figure>
}

export function ZoneMap({ zoneId, mapView, loading }: {
  zoneId?: string
  mapView?: MapView | null
  loading: boolean
}) {
  return <section className="admin-surface">
    <h2>{zoneId ? `구역 ${zoneId} 위치 지도` : '구역 위치 지도'}</h2>
    {mapView ? <Coordinates mapView={mapView} /> : <p className="admin-map-message">
      {loading ? '구역 위치 정보를 불러오는 중이에요.' : zoneId ? '이 구역의 보정된 위치 정보가 없어요.' : '구역을 선택해 주세요.'}
    </p>}
  </section>
}
