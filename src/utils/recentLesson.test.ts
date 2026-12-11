import { describe, expect, it } from 'vitest'
import { parseRecentLesson, recentLessonStorageKey, serializeRecentLesson } from './recentLesson'

describe('recent lesson reference', () => {
  it('round-trips the last lesson opened on this device', () => {
    const raw = serializeRecentLesson('course-1', 'lesson-4', 1234)
    expect(parseRecentLesson(raw)).toEqual({ courseId: 'course-1', lessonId: 'lesson-4', openedAt: 1234 })
  })
  it('rejects malformed, incomplete and unsafe storage values', () => {
    expect(parseRecentLesson(null)).toBeNull()
    expect(parseRecentLesson('{')).toBeNull()
    expect(parseRecentLesson(JSON.stringify({ courseId: 'c', lessonId: 'l' }))).toBeNull()
    expect(parseRecentLesson(JSON.stringify({ courseId: '', lessonId: 'l', openedAt: 1 }))).toBeNull()
  })
  it('uses a user-scoped key so browser profiles do not mix learners', () => {
    expect(recentLessonStorageKey('student-1')).not.toBe(recentLessonStorageKey('student-2'))
  })
})
