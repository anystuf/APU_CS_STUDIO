import { guidedSections } from './learningContent'
export type GuidedCheck = { question:string; options:string[]; answer:number; feedback:string; required?:boolean }
export type ConceptAttempt = { id:string; lesson_id:string; student_id:string; check_data:GuidedCheck; choice:number; correct:boolean; submitted_at:string }
export type ConceptItem = { section:number; title:string; data:GuidedCheck; required:boolean }
export function isGuidedCheck(v:unknown):v is GuidedCheck {
 if(!v||typeof v!=='object')return false
 const d=v as GuidedCheck
 return typeof d.question==='string'&&Array.isArray(d.options)&&d.options.every(x=>typeof x==='string')&&Number.isInteger(d.answer)&&d.answer>=0&&d.answer<d.options.length&&typeof d.feedback==='string'
}
// Content identity prevents an edited question from inheriting an old pass.
export function checkKey(d:GuidedCheck){return JSON.stringify([d.question,d.options,d.answer,d.feedback,d.required??true])}
export function lessonChecks(text:string):ConceptItem[]{
 if(!text.startsWith('# GUIDED LESSON\n'))return []
 return guidedSections(text).flatMap((s,section)=>{
  let optional=/^optional\b/i.test(s.title.replace(/^\d+\.\s*/,''))
  const result:ConceptItem[]=[]
  for(const part of s.markdown.split(/(```(?:check|demo|python|py)\n[\s\S]*?\n```)/g)){
   const match=part.match(/^```check\n([\s\S]*?)\n```$/)
   if(match){try{const d:unknown=JSON.parse(match[1]!);if(isGuidedCheck(d))result.push({section,title:s.title.split(' · ')[0]!,data:d,required:!optional&&d.required!==false})}catch{/* invalid authored check */}}
   else if(!part.startsWith('```'))for(const line of part.split('\n')){const h=line.match(/^#{3,6}\s+(.+)$/);if(h)optional=/^optional\b/i.test(s.title)||/^optional\b/i.test(h[1]!)}
  }
  return result
 })
}
export function attemptsFor(rows:ConceptAttempt[],data:GuidedCheck,student?:string){
 return rows.filter(r=>(!student||r.student_id===student)&&checkKey(r.check_data)===checkKey(data)).sort((a,b)=>a.submitted_at.localeCompare(b.submitted_at)||a.id.localeCompare(b.id))
}
export function conceptSummary(items:ConceptItem[],rows:ConceptAttempt[],student?:string){
 const checks=items.filter(x=>x.required).map(x=>attemptsFor(rows,x.data,student))
 return {required:checks.length,passed:checks.filter(a=>a.some(r=>r.correct)).length,answered:checks.filter(a=>a.length).length,firstCorrect:checks.filter(a=>a[0]?.correct).length,attempts:checks.reduce((n,a)=>n+a.length,0)}
}
export function lessonComplete(checks:{required:number;passed:number},coding:{required:number;passed:number}){
 return checks.required+coding.required>0&&checks.passed===checks.required&&coding.passed===coding.required
}
