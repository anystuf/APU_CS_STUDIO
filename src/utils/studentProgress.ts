import type { ProgressAttempt } from './lessonProgress'

export type ActivityProgressStatus = 'assigned' | 'in_progress' | 'submitted' | 'passed' | 'needs_attention'
export type AssessmentProgressStatus = 'assigned' | 'in_progress' | 'submitted' | 'closed'

export function activityProgressStatus(attempt: Pick<ProgressAttempt, 'status'> | undefined, hasDraft: boolean): ActivityProgressStatus {
  if (attempt?.status === 'passed') return 'passed'
  if (attempt?.status === 'failed') return 'needs_attention'
  if (attempt) return 'submitted'
  return hasDraft ? 'in_progress' : 'assigned'
}

export function assessmentProgressStatus(
  assessment: { status: string; due_at?: string | null },
  submission?: { status: string } | null,
  now = Date.now(),
): AssessmentProgressStatus {
  if (submission?.status === 'submitted') return 'submitted'
  const due = assessment.due_at ? new Date(assessment.due_at).getTime() : null
  if (assessment.status !== 'published' || (due !== null && Number.isFinite(due) && due <= now)) return 'closed'
  return submission?.status === 'draft' ? 'in_progress' : 'assigned'
}

export function summarizeStudentProgress(
  activities: { id: string; is_required?: boolean }[],
  activityStatuses: Map<string, ActivityProgressStatus>,
  assessments: { id: string; status: string; due_at?: string | null }[],
  assessmentSubmissions: Map<string, { status: string }>,
  now = Date.now(),
) {
  const required = activities.filter(activity => activity.is_required !== false)
  const assessmentStatuses = assessments.map(assessment =>
    assessmentProgressStatus(assessment, assessmentSubmissions.get(assessment.id), now),
  )
  return {
    requiredCodingTotal: required.length,
    requiredCodingPassed: required.filter(activity => activityStatuses.get(activity.id) === 'passed').length,
    assessmentsAssigned: assessmentStatuses.filter(status => status === 'assigned').length,
    assessmentsInProgress: assessmentStatuses.filter(status => status === 'in_progress').length,
    assessmentsSubmitted: assessmentStatuses.filter(status => status === 'submitted').length,
    assessmentsClosed: assessmentStatuses.filter(status => status === 'closed').length,
  }
}
