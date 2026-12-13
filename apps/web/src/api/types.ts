export type RequestKind = 'person_in_rip' | 'person_swept'
export type RequestStatus = 'open' | 'dispatched' | 'acked' | 'released'
export type ResponderRole = '조장' | '팀원' | '통제소'
export type RecipientState = 'queued' | 'sent' | 'received' | 'acked'

export type RequestSummary = {
  requestId: string
  status: RequestStatus
  stage: number
  version: number
}

type RequestEvent = {
  at: string
  requestId: string
  from: RequestStatus | null
  to: RequestStatus
  actor: string
  stage: number
  note?: string
  reason?: string
}

type Recipient = {
  responderId: string
  role: ResponderRole
  stage: number
  state: RecipientState
  sentAt: string | null
  receivedAt: string | null
  ackedAt: string | null
}

export type PatrolRequest = RequestSummary & {
  zoneId: string
  kind: RequestKind
  createdAt: string
  dispatchedAt: string | null
  ackedAt: string | null
  ackedBy: string | null
  releasedAt: string | null
  releasedBy: string | null
  releaseKind: 'field_completed' | 'admin_override' | null
  releaseReason: string | null
  events: RequestEvent[]
  recipients: Recipient[]
  stageStartedAt: string | null
  stageDeadlineAt: string | null
  escalationExhausted: boolean
  ackedStage: number | null
  serverNow: string
}

export type InboxRequest = RequestSummary &
  Pick<PatrolRequest, 'zoneId' | 'kind' | 'ackedBy' | 'dispatchedAt'> & {
    recipientState: Exclude<RecipientState, 'queued'>
    receivedAt: string | null
    stageOfRecipient: number
  }

export type RequestsResponse = { requests: PatrolRequest[]; serverNow: string }
export type InboxResponse = { responderId: string; requests: InboxRequest[]; serverNow: string }

export type Responder = {
  id: string
  role: ResponderRole
  zoneId: string | null
  name: string
  onDuty: boolean
}

type DutyCount = { onDuty: number; total: number }

export type RespondersResponse = {
  responders: Responder[]
  dutyByZone: Partial<Record<string, DutyCount>>
  controlCenter: DutyCount
}

export type LoginResponse = {
  accessToken: string
  expiresAt: string
  responder: Omit<Responder, 'onDuty'>
}

export type ClosureStatus = 'UNCONFIRMED' | 'CLOSED' | 'LIFTED'
export type ClosureAction = 'PUBLISH' | 'LIFT'
export type Assessment = 'UNASSESSABLE' | 'REVIEW_FIRST' | 'RIP_SUSPECTED' | 'NO_SIGNAL'
export type DetectionSource = 'MODEL_OUTPUT' | 'SIMULATED' | 'UNAVAILABLE'

export type Closure = {
  status: ClosureStatus
  version: number
  confirmedAt: string | null
  message: string | null
}

export type Observation = {
  source: 'UNAVAILABLE'
  observedAt: null
  ripIndex: null
  waveHeightM: null
  wavePeriodS: null
  windSpeedMps: null
}

export type PublicZone = { demo: true; zoneId: string; closure: Closure; observation: Observation }

export type Detection = { bbox: [number, number, number, number]; score: number | null }
export type PersonDetection = Detection & { inWater: boolean | null; dwellSeconds: number | null }

export type Scene = {
  sceneId: string
  cameraId: string
  zoneId: string
  capturedAt: string | null
  mediaPath: string | null
  inputMode: 'ARCHIVE' | 'SIMULATED'
  assessment: Assessment
  rip: { source: DetectionSource; detections: Detection[] }
  people: { source: DetectionSource; detections: PersonDetection[] }
}

export type SceneSummary = Omit<Scene, 'cameraId' | 'rip' | 'people'>
export type ScenesResponse = { scenes: SceneSummary[] }

export type MapPoint = { x: number; y: number }
export type MapView = {
  unit: string
  people: (MapPoint | null)[]
  rip: ([MapPoint, MapPoint, MapPoint, MapPoint] | null)[]
}

export type ZoneSummary = Omit<PublicZone, 'demo'> & {
  assessment: Assessment | null
  analysis: {
    ripSource: DetectionSource
    peopleSource: DetectionSource
    ripBoxes: number
    people: number
    peopleInRip: number
  } | null
  request: RequestSummary | null
}

export type ZoneDetail = ZoneSummary & {
  scene: Scene | null
  mapView: MapView | null
  serverNow: string
  instanceId: string
}

export type ZonesResponse = {
  zones: ZoneSummary[]
  serverNow: string
  instanceId: string
  dataAt: string | null
  inputMode: '실제' | '혼합' | '전체 모의'
}

export type SceneResponse = { scene: Scene | null }
export type Playback = {
  zoneId: string
  intervalSeconds: number
  frames: number
  running: boolean
  loop: boolean | null
  frameIndex: number | null
  sceneId: string | null
  startedAt: string | null
}
export type PlaybackResponse = { playbacks: Playback[] }
