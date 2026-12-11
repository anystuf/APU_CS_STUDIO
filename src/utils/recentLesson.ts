export type RecentLessonReference = { courseId: string; lessonId: string; openedAt: number }

export function recentLessonStorageKey(userId: string) {
  return 'apu-recent-lesson:' + userId
}

export function parseRecentLesson(value: string | null): RecentLessonReference | null {
  if (!value) return null
  try {
    const parsed = JSON.parse(value) as Partial<RecentLessonReference>
    if (typeof parsed.courseId !== 'string' || !parsed.courseId.trim()) return null
    if (typeof parsed.lessonId !== 'string' || !parsed.lessonId.trim()) return null
    if (typeof parsed.openedAt !== 'number' || !Number.isFinite(parsed.openedAt)) return null
    return { courseId: parsed.courseId, lessonId: parsed.lessonId, openedAt: parsed.openedAt }
  } catch {
    return null
  }
}

export function serializeRecentLesson(courseId: string, lessonId: string, openedAt = Date.now()) {
  return JSON.stringify({ courseId, lessonId, openedAt } satisfies RecentLessonReference)
}
