const supersededAssessmentIds = new Set([
  'c9ecdc7f-3eb0-41bb-b2ad-74b522b051d2',
  '61ce36f1-f6fd-4363-96c8-c14e98e50f9a',
])

export function isSupersededAssessment(id: string) {
  return supersededAssessmentIds.has(id)
}
