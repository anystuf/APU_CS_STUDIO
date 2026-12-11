import { describe, expect, it } from 'vitest'
import { activityProgressStatus, assessmentProgressStatus, summarizeStudentProgress } from './studentProgress'

describe('student activity progress', () => {
  it('prioritizes the latest passed or failed attempt over a saved draft', () => {
    expect(activityProgressStatus({ status: 'passed' }, true)).toBe('passed')
    expect(activityProgressStatus({ status: 'failed' }, true)).toBe('needs_attention')
  })
  it('distinguishes submitted, in-progress and assigned activities', () => {
    expect(activityProgressStatus({ status: 'submitted' }, false)).toBe('submitted')
    expect(activityProgressStatus(undefined, true)).toBe('in_progress')
    expect(activityProgressStatus(undefined, false)).toBe('assigned')
  })
})

describe('student assessment progress', () => {
  const now = Date.parse('2026-12-11T08:00:00Z')
  it('keeps submitted work in history even after the due date', () => {
    expect(assessmentProgressStatus({ status: 'published', due_at: '2026-12-10T08:00:00Z' }, { status: 'submitted' }, now)).toBe('submitted')
  })
  it('separates drafts, assigned work and closed assessments', () => {
    expect(assessmentProgressStatus({ status: 'published' }, { status: 'draft' }, now)).toBe('in_progress')
    expect(assessmentProgressStatus({ status: 'published' }, null, now)).toBe('assigned')
    expect(assessmentProgressStatus({ status: 'closed' }, null, now)).toBe('closed')
    expect(assessmentProgressStatus({ status: 'published', due_at: '2026-12-10T08:00:00Z' }, null, now)).toBe('closed')
  })
  it('does not count optional activities as required coding progress', () => {
    const result = summarizeStudentProgress(
      [{ id: 'a', is_required: true }, { id: 'b', is_required: false }],
      new Map<string, import('./studentProgress').ActivityProgressStatus>([['a', 'passed'], ['b', 'passed']]),
      [{ id: 'exam', status: 'published' }, { id: 'old', status: 'closed' }],
      new Map([['exam', { status: 'draft' }]]),
      now,
    )
    expect(result).toEqual({
      requiredCodingTotal: 1, requiredCodingPassed: 1,
      assessmentsAssigned: 0, assessmentsInProgress: 1, assessmentsSubmitted: 0, assessmentsClosed: 1,
    })
  })
})
