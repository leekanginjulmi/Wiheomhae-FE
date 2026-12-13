import type {
  ClosureAction,
  InboxResponse,
  LoginResponse,
  PatrolRequest,
  Playback,
  PlaybackResponse,
  PublicZone,
  RequestKind,
  RequestsResponse,
  Responder,
  RespondersResponse,
  SceneResponse,
  ScenesResponse,
  ZoneDetail,
  ZonesResponse,
} from './types'

export type { PatrolRequest } from './types'

export type Auth = { token: string; responderId?: string }

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly currentVersion?: number
  readonly currentStatus?: string
  readonly existingRequestId?: string
  readonly retryAfter?: string

  constructor(
    status: number,
    code: string,
    message: string,
    info?: { body?: Record<string, unknown>; retryAfter?: string; cause?: unknown },
  ) {
    super(message, { cause: info?.cause })
    this.name = 'ApiError'
    this.status = status
    this.code = code
    const body = info?.body
    if (typeof body?.currentVersion === 'number') this.currentVersion = body.currentVersion
    if (typeof body?.currentStatus === 'string') this.currentStatus = body.currentStatus
    if (typeof body?.existingRequestId === 'string') this.existingRequestId = body.existingRequestId
    this.retryAfter = info?.retryAfter
  }
}

async function request<T>(path: string, signal?: AbortSignal, auth?: Auth, body?: object): Promise<T> {
  const headers = new Headers({ Accept: 'application/json' })
  if (auth) {
    headers.set('Authorization', `Bearer ${auth.token}`)
    if (path.startsWith('/responder/') && auth.responderId !== undefined) {
      headers.set('X-Responder-Id', auth.responderId)
    }
  }
  if (body) headers.set('Content-Type', 'application/json')

  let response: Response
  try {
    response = await fetch(`/demo/api${path}`, {
      method: body ? 'POST' : 'GET',
      headers,
      body: body && JSON.stringify(body),
      cache: 'no-store',
      credentials: 'omit',
      mode: 'same-origin',
      redirect: 'error',
      signal,
    })
  } catch (cause) {
    signal?.throwIfAborted()
    throw new ApiError(0, 'NETWORK_ERROR', '서버에 연결하지 못했어.', { cause })
  }

  let payload: unknown
  try {
    payload = await response.json()
  } catch (cause) {
    signal?.throwIfAborted()
    if (response.ok) {
      throw new ApiError(response.status, 'INVALID_RESPONSE', '서버 응답을 읽을 수 없어.', { cause })
    }
  }

  const record = payload && typeof payload === 'object' && !Array.isArray(payload)
    ? payload as Record<string, unknown>
    : undefined
  if (!response.ok) {
    const code = typeof record?.error === 'string' ? record.error : 'HTTP_ERROR'
    const detail = typeof record?.detail === 'string' && record.detail.trim()
      ? record.detail
      : `서버 요청에 실패했어 (HTTP ${response.status}).`
    throw new ApiError(response.status, code, detail, {
      body: record,
      retryAfter: response.headers.get('Retry-After') ?? undefined,
    })
  }
  if (!record) {
    throw new ApiError(response.status, 'INVALID_RESPONSE', '서버 응답 형식이 올바르지 않아.')
  }
  return record as T
}

// 영상·이미지는 Authorization 헤더가 필요해 <img src>로 직접 열 수 없으므로 blob으로 받는다.
async function fetchMedia(filename: string, token: string, signal?: AbortSignal) {
  const response = await fetch(`/demo/api/admin/media/${encodeURIComponent(filename)}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store', credentials: 'omit', mode: 'same-origin', redirect: 'error', signal,
  })
  if (!response.ok) throw new ApiError(response.status, 'MEDIA_ERROR', `미디어를 불러오지 못했어 (HTTP ${response.status}).`)
  return response.blob()
}

export function loginResponder(responderId: string, pin: string, signal?: AbortSignal) {
  return request<LoginResponse>('/responder/login', signal, undefined, { responderId, pin })
}

export function createApi({ token, responderId }: Auth) {
  const auth = { token, responderId }
  const call = <T>(path: string, signal?: AbortSignal, body?: object) =>
    request<T>(path, signal, auth, body)
  const encode = encodeURIComponent

  return {
    zones: (signal?: AbortSignal) => call<ZonesResponse>('/admin/zones', signal),
    zone: (zoneId: string, signal?: AbortSignal) =>
      call<ZoneDetail>(`/admin/zones/${encode(zoneId)}`, signal),
    requests: (signal?: AbortSignal) => call<RequestsResponse>('/admin/requests', signal),
    responders: (signal?: AbortSignal) => call<RespondersResponse>('/admin/responders', signal),
    createRequest: (zoneId: string, kind: RequestKind, signal?: AbortSignal) =>
      call<PatrolRequest>('/admin/requests', signal, { zoneId, kind }),
    dispatch: (id: string, expectedVersion: number, signal?: AbortSignal) =>
      call<PatrolRequest>(`/admin/requests/${encode(id)}/dispatch`, signal, { expectedVersion }),
    adminRelease: (id: string, expectedVersion: number, reason: string, signal?: AbortSignal) =>
      call<PatrolRequest>(`/admin/requests/${encode(id)}/release`, signal, { expectedVersion, reason }),
    duty: (id: string, onDuty: boolean, signal?: AbortSignal) =>
      call<Responder>(`/admin/responders/${encode(id)}/duty`, signal, { onDuty }),
    inbox: (signal?: AbortSignal) => call<InboxResponse>('/responder/inbox', signal),
    ack: (id: string, expectedVersion: number, signal?: AbortSignal) =>
      call<PatrolRequest>(`/responder/requests/${encode(id)}/ack`, signal, { expectedVersion }),
    release: (id: string, expectedVersion: number, signal?: AbortSignal) =>
      call<PatrolRequest>(`/responder/requests/${encode(id)}/release`, signal, { expectedVersion }),
    media: (filename: string, signal?: AbortSignal) => fetchMedia(filename, auth.token, signal),
    sceneNow: (signal?: AbortSignal) => call<SceneResponse>('/admin/scene', signal),
    scenes: (signal?: AbortSignal) => call<ScenesResponse>('/admin/scenes', signal),
    selectScene: (sceneId: string, signal?: AbortSignal) =>
      call<SceneResponse>('/admin/scene', signal, { sceneId }),
    playbacks: (signal?: AbortSignal) => call<PlaybackResponse>('/admin/playback', signal),
    controlPlayback: (zoneId: string, action: 'start' | 'stop', loop: boolean, signal?: AbortSignal) =>
      call<Playback>('/admin/playback', signal, { zoneId, action, loop }),
    adminClosure: (zoneId: string, action: ClosureAction, expectedVersion: number, signal?: AbortSignal) =>
      call<PublicZone>(`/admin/zones/${encode(zoneId)}/closure`, signal, { action, expectedVersion }),
  }
}

export type Api = ReturnType<typeof createApi>
