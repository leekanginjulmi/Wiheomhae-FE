import type { Assessment, ZoneSummary } from '../../api/types'

// 구역 판정(assessment)과 입수객 탐지 결과는 별개다. 탐지 0건을 "안전"으로 해석하지 않는다.
export const assessmentLabels: Record<Assessment, string> = {
  UNASSESSABLE: '판독 불가',
  NO_SIGNAL: '신호 없음',
  REVIEW_FIRST: '확인 우선',
  RIP_SUSPECTED: '이안류 의심',
}

export function peopleLabel(analysis: ZoneSummary['analysis']) {
  if (!analysis) return '판정 정보 없음'
  if (analysis.peopleSource === 'UNAVAILABLE') return '판독 불가'
  if (analysis.people === 0) return analysis.peopleSource === 'MODEL_OUTPUT' ? '입수객 탐지 0건' : '입수객 없음(모의)'
  return `입수객 탐지 ${analysis.people}건`
}
