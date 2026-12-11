import { describe, expect, it } from 'vitest'
import { isSupersededAssessment } from './assessmentVisibility'

describe('superseded assessment visibility',()=>{
  it('identifies known superseded versions without changing assessment records',()=>{
    expect(isSupersededAssessment('c9ecdc7f-3eb0-41bb-b2ad-74b522b051d2')).toBe(true)
    expect(isSupersededAssessment('61ce36f1-f6fd-4363-96c8-c14e98e50f9a')).toBe(true)
    expect(isSupersededAssessment('current-assessment')).toBe(false)
  })
})
