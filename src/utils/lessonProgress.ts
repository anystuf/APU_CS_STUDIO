export type ProgressAttempt={id:string;student_id:string;activity_id:string;status:string;score:number|string;submitted_at:string;attempt_number:number}
export type ProgressDraft={student_id:string;activity_id:string;updated_at:string}
export type ProgressActivity={id:string;is_required?:boolean;max_score:number}
export function latestAttempts(attempts:ProgressAttempt[]){
 const result=new Map<string,ProgressAttempt>()
 for(const a of attempts){const key=a.student_id+':'+a.activity_id;const old=result.get(key);if(!old||a.submitted_at>old.submitted_at||(a.submitted_at===old.submitted_at&&a.attempt_number>old.attempt_number))result.set(key,a)}
 return result
}
export function progressCell(studentId:string,activityId:string,latest:Map<string,ProgressAttempt>,drafts:Set<string>){
 const key=studentId+':'+activityId;const attempt=latest.get(key)
 return {attempt,status:attempt?attempt.status==='passed'?'Passed':attempt.status==='failed'?'Needs attention':'Submitted':drafts.has(key)?'Draft saved':'No work'}
}
export function summarizeStudent(studentId:string,activities:ProgressActivity[],latest:Map<string,ProgressAttempt>,drafts:Set<string>){
 const required=activities.filter(a=>a.is_required!==false)
 const cells=required.map(a=>progressCell(studentId,a.id,latest,drafts))
 return {required:required.length,passed:cells.filter(c=>c.status==='Passed').length,submitted:cells.filter(c=>c.attempt).length,drafts:cells.filter(c=>c.status==='Draft saved').length}
}
