import type { RequestKind, RequestStatus } from '../../api/types'

export const requestKinds: Record<RequestKind, string> = {
  person_in_rip: '이안류 구역 내 입수객',
  person_swept: '표류 입수객',
}

export const requestStatuses: Record<RequestStatus, string> = {
  open: '확인 요청',
  dispatched: '호출 전송',
  acked: '확인 진행 중',
  released: '요청 종료',
}
