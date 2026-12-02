import {describe,it,expect} from 'vitest'
import {latestAttempts,progressCell,summarizeStudent,type ProgressAttempt} from './lessonProgress'
const attempt=(id:string,activity_id:string,status:string,submitted_at:string,attempt_number=1):ProgressAttempt=>({id,activity_id,student_id:'student',status,submitted_at,attempt_number,score:status==='passed'?100:0})
describe('lesson progress',()=>{
 it('uses the latest attempt rather than counting every attempt',()=>{
  const a=attempt('a','core','passed','2026-12-01')
  const b=attempt('b','core','failed','2026-12-02',2)
  const latest=latestAttempts([b,a])
  expect(progressCell('student','core',latest,new Set()).status).toBe('Needs attention')
  expect(summarizeStudent('student',[{id:'core',max_score:100}],latest,new Set())).toEqual({required:1,passed:0,submitted:1,drafts:0})
 })
 it('distinguishes saved drafts, missing work, and ungraded submissions',()=>{
  const latest=latestAttempts([attempt('a','review','submitted','2026-12-01')])
  const drafts=new Set(['student:draft'])
  expect(progressCell('student','draft',latest,drafts).status).toBe('Draft saved')
  expect(progressCell('student','missing',latest,drafts).status).toBe('No work')
  expect(progressCell('student','review',latest,drafts).status).toBe('Submitted')
 })
 it('does not require optional challenges or count other students',()=>{
  const latest=latestAttempts([attempt('a','core','passed','2026-12-01')])
  const activities=[{id:'core',max_score:100},{id:'extension',is_required:false,max_score:20}]
  expect(summarizeStudent('student',activities,latest,new Set())).toEqual({required:1,passed:1,submitted:1,drafts:0})
  expect(summarizeStudent('other',activities,latest,new Set()).passed).toBe(0)
 })
})
