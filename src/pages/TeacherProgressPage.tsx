import { useCallback,useEffect,useMemo,useState } from 'react'
import { Link,useParams,useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase/client'
import { useAuth } from '../features/auth/AuthProvider'
import type { Activity,Course,Lesson,Module,Profile } from '../types/classroom'
import { latestAttempts,progressCell,summarizeStudent,type ProgressAttempt,type ProgressDraft } from '../utils/lessonProgress'
import { displayTitle,displayActivityTitle } from '../utils/learningContent'
import { ConceptProgressPanel } from '../components/ConceptProgressPanel'
import '../components/teacher-lessons.css'
type Preferences={excluded:string[];excused:Record<string,string[]>}
function readPreferences(key:string):Preferences {try{const p=JSON.parse(localStorage.getItem(key)??'null');if(p&&Array.isArray(p.excluded)&&p.excused&&typeof p.excused==='object')return p}catch{/* browser preference only */}return {excluded:[],excused:{}}}
export function TeacherProgressPage(){const {courseId}=useParams();const {session}=useAuth();return <ProgressView key={courseId+':'+session?.user.id} courseId={courseId!} preferenceKey={`apu-progress:${session?.user.id}:${courseId}`}/>}
function ProgressView({courseId,preferenceKey}:{courseId:string;preferenceKey:string}){
 const [params,setParams]=useSearchParams()
 const [course,setCourse]=useState<Course|null>(null)
 const [modules,setModules]=useState<Module[]>([])
 const [lessons,setLessons]=useState<Lesson[]>([])
 const [activities,setActivities]=useState<Activity[]>([])
 const [students,setStudents]=useState<Profile[]>([])
 const [attempts,setAttempts]=useState<ProgressAttempt[]>([])
 const [drafts,setDrafts]=useState<ProgressDraft[]>([])
 const [prefs,setPrefs]=useState(()=>readPreferences(preferenceKey))
 const [includeTest,setIncludeTest]=useState(false)
 const [loading,setLoading]=useState(true)
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')
 const [query,setQuery]=useState('')
 const load=useCallback(async()=>{setLoading(true);setError('');try{
  const [c,m,l,a,e]=await Promise.all([
   supabase.from('cs_courses').select('*').eq('id',courseId).single(),
   supabase.from('cs_modules').select('*').eq('course_id',courseId).eq('status','published').order('position'),
   supabase.from('cs_lessons').select('*,cs_modules!inner(course_id,status)').eq('cs_modules.course_id',courseId).eq('cs_modules.status','published').eq('status','published').order('position'),
   supabase.from('cs_activities').select('*,cs_lessons!inner(status,cs_modules!inner(course_id,status))').eq('cs_lessons.cs_modules.course_id',courseId).eq('cs_lessons.cs_modules.status','published').eq('cs_lessons.status','published').eq('status','published').order('position'),
   supabase.from('cs_enrollments').select('student_id').eq('course_id',courseId)
  ])
  const bad=[c,m,l,a,e].find(r=>r.error);if(bad?.error||!c.data)throw bad?.error??new Error('Course unavailable')
  const ids=(e.data??[]).map(x=>x.student_id)
  const taskIds=(a.data??[]).map(x=>x.id)
  const p=ids.length?await supabase.from('cs_profiles').select('id,full_name,email,role').in('id',ids).order('full_name'): {data:[],error:null}
  if(p.error)throw p.error
  const nextAttempts:ProgressAttempt[]=[];const nextDrafts:ProgressDraft[]=[]
  for(let start=0;start<taskIds.length;start+=50){
   const batch=taskIds.slice(start,start+50)
   if(!ids.length)break
   for(let offset=0;;offset+=500){const r=await supabase.from('cs_activity_attempts').select('id,activity_id,student_id,score,status,submitted_at,attempt_number').in('activity_id',batch).in('student_id',ids).order('id').range(offset,offset+499);if(r.error)throw r.error;nextAttempts.push(...(r.data??[]) as ProgressAttempt[]);if((r.data??[]).length<500)break}
   for(let offset=0;;offset+=500){const r=await supabase.from('cs_code_workspaces').select('student_id,activity_id,updated_at').in('activity_id',batch).in('student_id',ids).order('id').range(offset,offset+499);if(r.error)throw r.error;nextDrafts.push(...(r.data??[]) as ProgressDraft[]);if((r.data??[]).length<500)break}
  }
  setCourse(c.data);setModules(m.data??[]);setLessons((l.data??[]) as unknown as Lesson[]);setActivities((a.data??[]) as unknown as Activity[]);setStudents((p.data??[]) as Profile[]);setAttempts(nextAttempts);setDrafts(nextDrafts)
 }catch{setError('Could not load student progress. Check your connection and course permissions.')}finally{setLoading(false)}},[courseId])
 useEffect(()=>{void load()},[load])
 const latest=useMemo(()=>latestAttempts(attempts),[attempts])
 const draftKeys=useMemo(()=>new Set(drafts.map(d=>d.student_id+':'+d.activity_id)),[drafts])
 const ordered=[...lessons].sort((a,b)=>(b.created_at??'').localeCompare(a.created_at??''))
 const selected=ordered.find(l=>l.id===params.get('lesson'))??ordered[0]
 const selectedId=selected?.id??''
 const tasks=activities.filter(a=>a.lesson_id===selectedId)
 const isTest=(p:Profile)=>courseId==='ac79bd77-11c1-4bb0-bcfc-21bef4484785'&&p.full_name.trim().toLowerCase()==='nguyentran'
 const excluded=(p:Profile)=>prefs.excluded.includes(p.id)||(!includeTest&&isTest(p))
 const excused=prefs.excused[selectedId]??[]
 const expected=students.filter(p=>!excluded(p)&&!excused.includes(p.id))
 const stats=expected.map(p=>summarizeStudent(p.id,tasks,latest,draftKeys))
 const completed=stats.filter(s=>s.required>0&&s.passed===s.required).length
 const submitted=stats.filter(s=>s.required>0&&s.submitted===s.required).length
 const update=(next:Preferences)=>{setPrefs(next);try{localStorage.setItem(preferenceKey,JSON.stringify(next));setNotice('Tracking preferences saved in this browser.')}catch{setNotice('Preferences changed for this session only.')}}
 const toggleExcluded=(id:string)=>update({...prefs,excluded:prefs.excluded.includes(id)?prefs.excluded.filter(x=>x!==id):[...prefs.excluded,id]})
 const toggleExcused=(id:string)=>update({...prefs,excused:{...prefs.excused,[selectedId]:excused.includes(id)?excused.filter(x=>x!==id):[...excused,id]}})
 return <main className="page teacher-progress"><Link className="back" to={`/teacher/course/${courseId}`}>← Course lessons</Link><div className="page-heading"><div><p className="eyebrow">CLASS PROGRESS</p><h1>{course?displayTitle(course.title):'Student progress'}</h1></div><button className="button secondary compact" disabled={loading} onClick={()=>void load()}>Refresh data</button></div>
 <p className="lede">Track saved drafts, latest submissions and passed coding tests. Concept checks measure understanding; coding tests measure output correctness. Neither alone proves mastery.</p>
 {loading&&<p role="status">Loading progress…</p>}{error&&<div className="alert" role="alert">{error}<button onClick={()=>void load()}>Retry</button></div>}
 {!loading&&!error&&<><div className="teacher-lesson-filters"><label className="field">Lesson<select value={selectedId} onChange={e=>setParams({lesson:e.target.value})}>{ordered.map(l=><option value={l.id} key={l.id}>{modules.find(m=>m.id===l.module_id)?.title} · {displayTitle(l.title)}</option>)}</select></label><label className="field">Find student<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Student name"/></label></div>
 {selected&&<><div className="teacher-lesson-actions"><Link className="button secondary compact" to={`/teacher/lesson/${selectedId}`}>View lesson</Link><Link className="button secondary compact" to={`/teacher/lesson/${selectedId}?present=1`}>Present</Link></div>
 <div className="progress-metrics"><div><small>Expected students</small><strong>{expected.length}</strong></div><div><small>All required submitted</small><strong>{submitted}/{expected.length}</strong></div><div><small>All required passed</small><strong>{completed}/{expected.length}</strong></div><div><small>Excused / excluded</small><strong>{students.length-expected.length}</strong></div></div>
 {!tasks.some(a=>a.is_required!==false)&&<p className="status">No published required coding activities in this lesson. Completion is not applicable.</p>}
 <ConceptProgressPanel key={selectedId} lessonId={selectedId} text={selected.introduction??''} students={students.map(p=>({id:p.id,full_name:p.full_name,expected:!excluded(p)&&!excused.includes(p.id),coding:summarizeStudent(p.id,tasks,latest,draftKeys)}))}/><h2>{displayTitle(selected.title)}</h2><p className="work-meta">Latest attempt per activity. Extension activities do not affect required completion. Click a cell to review the student's code.</p>
 <div className="progress-table-wrap"><table className="progress-table"><thead><tr><th scope="col">Student</th>{tasks.map(a=><th key={a.id} scope="col"><Link to={`/teacher/submissions?activity=${a.id}&tab=submitted`}>{displayActivityTitle(a.title)}</Link><small>{a.is_required===false?'Extension':'Required'} · {a.max_score} pts</small></th>)}<th scope="col">Required passed</th><th scope="col">Attendance / tracking</th></tr></thead><tbody>{students.filter(p=>p.full_name.toLowerCase().includes(query.toLowerCase())).map(p=>{const s=summarizeStudent(p.id,tasks,latest,draftKeys);return <tr key={p.id} className={excluded(p)||excused.includes(p.id)?'progress-muted':''}><th scope="row">{p.full_name||'Student'}{isTest(p)&&<small>Teacher test account</small>}</th>{tasks.map(a=>{const cell=progressCell(p.id,a.id,latest,draftKeys);return <td key={a.id}><Link className={cell.status==='Passed'?'progress-passed':cell.status==='Needs attention'?'progress-attention':''} to={`/teacher/submissions?activity=${a.id}&student=${p.id}&tab=${cell.attempt?'submitted':'saved'}`}>{cell.status}{cell.attempt&&<small>{Number(cell.attempt.score)}/{a.max_score} pts · attempt {cell.attempt.attempt_number}</small>}</Link></td>})}<td>{s.required?s.passed+'/'+s.required:'N/A'}</td><td>{isTest(p)&&!includeTest?'Excluded (test)':excluded(p)?'Excluded':excused.includes(p.id)?'Excused':'Expected'}<div className="progress-row-actions">{!isTest(p)&&<button onClick={()=>toggleExcluded(p.id)}>{prefs.excluded.includes(p.id)?'Include':'Exclude'}</button>}{!excluded(p)&&<button onClick={()=>toggleExcused(p.id)}>{excused.includes(p.id)?'Undo excused':'Mark excused'}</button>}</div></td></tr>})}</tbody></table></div></>}
 <label className="progress-preference"><input type="checkbox" checked={includeTest} onChange={e=>setIncludeTest(e.target.checked)}/> Include teacher test account in totals</label><p className="work-meta">Exclusions and excused status are local tracking preferences only, saved in this browser. They do not change enrollments, grades or submissions. {notice}</p>
 <h2>Course-wide coding progress</h2><p className="work-meta">Published required coding activities only; assessments are reviewed separately. Excused lesson activities are omitted from each student's course totals.</p><div className="progress-table-wrap"><table className="progress-table"><thead><tr><th>Student</th><th>Required submitted</th><th>Required passed</th><th>Passed percentage</th></tr></thead><tbody>{students.filter(p=>!excluded(p)&&p.full_name.toLowerCase().includes(query.toLowerCase())).map(p=>{const eligible=activities.filter(a=>!(prefs.excused[a.lesson_id]??[]).includes(p.id));const s=summarizeStudent(p.id,eligible,latest,draftKeys);return <tr key={p.id}><th scope="row">{p.full_name}</th><td>{s.submitted}/{s.required}</td><td>{s.passed}/{s.required}</td><td>{s.required?<><progress value={s.passed} max={s.required}/> {Math.round(s.passed/s.required*100)}%</>:'N/A'}</td></tr>})}</tbody></table></div></>}
 </main>
}
