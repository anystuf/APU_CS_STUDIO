import { useConceptAttempts } from '../features/concepts/useConceptAttempts'
import { conceptSummary,lessonChecks,lessonComplete } from '../utils/conceptProgress'
type Student={id:string;full_name:string;expected:boolean;coding:{required:number;passed:number}}
export function ConceptProgressPanel({lessonId,text,students}:{lessonId:string;text:string;students:Student[]}){
 const data=useConceptAttempts(lessonId,undefined,true)
 const checks=lessonChecks(text)
 const required=checks.filter(c=>c.required)
 if(!required.length)return null
 const sections=[...new Set(required.map(c=>c.section))].map(index=>({index,title:required.find(c=>c.section===index)!.title,items:required.filter(c=>c.section===index)}))
 const expected=students.filter(s=>s.expected)
 const done=expected.filter(s=>lessonComplete(conceptSummary(checks,data.rows,s.id),s.coding)).length
 return <section aria-label="Concept check progress"><h2>Check Your Understanding</h2><p className="work-meta">Saved answers, first-attempt accuracy and retries. Updates every 10 seconds while this page is open. Optional checks do not affect completion.</p>{data.loading?<p role="status">Loading answers…</p>:data.error?<p role="alert">{data.error} <button onClick={()=>void data.load()}>Retry</button></p>:<><div className="progress-metrics"><div><small>All concept checks passed</small><strong>{expected.filter(s=>conceptSummary(checks,data.rows,s.id).passed===required.length).length}/{expected.length}</strong></div><div><small>Lesson completed (checks + coding)</small><strong>{done}/{expected.length}</strong></div></div><div className="progress-table-wrap"><table className="progress-table"><thead><tr><th>Student</th>{sections.map(s=><th key={s.index}>{s.title}</th>)}<th>First try correct</th><th>Retries</th><th>Required coding</th><th>Lesson</th></tr></thead><tbody>{students.map(s=>{const total=conceptSummary(checks,data.rows,s.id);return <tr key={s.id} className={!s.expected?'progress-muted':''}><th scope="row">{s.full_name}</th>{sections.map(section=>{const stat=conceptSummary(section.items,data.rows,s.id);return <td key={section.index} className={stat.passed===stat.required?'progress-passed':stat.answered?'progress-attention':''}>{stat.passed}/{stat.required}<small>{stat.answered?'Answered '+stat.answered:'Not started'}</small></td>})}<td>{total.firstCorrect}/{total.answered}</td><td>{total.attempts-total.answered}</td><td>{s.coding.passed}/{s.coding.required}</td><td>{!s.expected?'Excluded / excused':lessonComplete(total,s.coding)?'Completed':'In progress'}</td></tr>})}</tbody></table></div></>}</section>
}
