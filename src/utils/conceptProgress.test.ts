import { describe,it,expect } from 'vitest'
import { lessonChecks,conceptSummary,lessonComplete,type ConceptAttempt } from './conceptProgress'
const check={question:'Which?',options:['A','B'],answer:1,feedback:'Because'}
const fence=(d=check)=>'\n```check\n'+JSON.stringify(d)+'\n```\n'
const body='# GUIDED LESSON\n## 1. Lists · 5 min'+fence()+'### Optional example\n'+fence({...check,question:'Optional'})+'## Optional review\n'+fence({...check,question:'Review'})
const row=(id:string,choice:number,correct:boolean):ConceptAttempt=>({id,student_id:'s',lesson_id:'l',check_data:check,choice,correct,submitted_at:'2026-12-03T00:00:0'+id+'Z'})
describe('concept progress',()=>{
 it('excludes optional questions from required completion',()=>{expect(lessonChecks(body).map(x=>x.required)).toEqual([true,false,false])})
 it('tracks first attempt, retries and persistent passing evidence',()=>{expect(conceptSummary(lessonChecks(body),[row('1',0,false),row('2',1,true)],'s')).toEqual({required:1,passed:1,answered:1,firstCorrect:0,attempts:2})})
 it('does not give credit to a different student or edited question',()=>{expect(conceptSummary(lessonChecks(body),[row('1',1,true)],'other').passed).toBe(0);expect(conceptSummary(lessonChecks(body.replace('Which?','Changed?')),[row('1',1,true)],'s').passed).toBe(0)})
 it('requires both conceptual and coding evidence',()=>{expect(lessonComplete({required:1,passed:1},{required:1,passed:0})).toBe(false);expect(lessonComplete({required:1,passed:1},{required:1,passed:1})).toBe(true);expect(lessonComplete({required:0,passed:0},{required:0,passed:0})).toBe(false)})
})
