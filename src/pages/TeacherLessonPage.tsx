import { useCallback,useEffect,useState } from 'react'
import { Link,useParams,useSearchParams } from 'react-router-dom'
import { Monitor,ArrowLeft,ClipboardCheck } from 'lucide-react'
import { supabase } from '../lib/supabase/client'
import { GuidedLesson,LearningInstructions } from '../components/LearningInstructions'
import { displayTitle,displayActivityTitle } from '../utils/learningContent'
import type { Lesson,Module,Activity } from '../types/classroom'
import { lessonScripts } from '../utils/teacherScripts'
import '../components/teacher-lessons.css'

export function TeacherLessonPage(){
 const {lessonId}=useParams()
 return <LessonView key={lessonId} lessonId={lessonId!}/>
}
function LessonView({lessonId}:{lessonId:string}){
 const [params,setParams]=useSearchParams()
 const presenting=params.get('present')==='1'
 const script=lessonScripts[lessonId]
 const showScript=!!script&&(params.get('script')==='1'||(!presenting&&params.get('script')!=='0'))
 const toggleScript=()=>{const next=new URLSearchParams(params);next.set('script',showScript?'0':'1');setParams(next)}
 const [lesson,setLesson]=useState<Lesson|null>(null)
 const [module,setModule]=useState<Module|null>(null)
 const [activities,setActivities]=useState<Activity[]>([])
 const [loading,setLoading]=useState(true)
 const [error,setError]=useState('')
 const load=useCallback(async()=>{setLoading(true);setError('');try{
  const l=await supabase.from('cs_lessons').select('*').eq('id',lessonId).single()
  if(l.error||!l.data)throw l.error??new Error('Lesson not found')
  const [m,a]=await Promise.all([supabase.from('cs_modules').select('*').eq('id',l.data.module_id).single(),supabase.from('cs_activities').select('*').eq('lesson_id',lessonId).order('position')])
  if(m.error||a.error||!m.data)throw m.error??a.error??new Error('Chapter not found')
  setLesson(l.data as Lesson);setModule(m.data as Module);setActivities((a.data??[]) as Activity[])
 }catch{setError('Lesson unavailable. Check your course permissions or retry.')}finally{setLoading(false)}},[lessonId])
 useEffect(()=>{void load()},[load])
 return <main className={`page teacher-lesson-view${presenting?' teacher-lesson-present':''}`}>
  <div className="teacher-lesson-toolbar">{module&&<Link className="back" to={`/teacher/course/${module.course_id}`}><ArrowLeft size={16}/> Course lessons</Link>}<button className="button secondary compact" onClick={()=>setParams(presenting?{}:{present:'1'})}><Monitor size={16}/> {presenting?'Exit presentation':'Present lesson'}</button>{script&&<button className="button secondary compact" aria-pressed={showScript} onClick={toggleScript}>{showScript?'Hide teaching script':'Show teaching script'}</button>}{!presenting&&module&&<Link className="button secondary compact" to={`/teacher/course/${module.course_id}/progress?lesson=${lessonId}`}><ClipboardCheck size={16}/> Student progress</Link>}</div>
  {loading&&<p role="status">Loading lesson…</p>}{error&&<div className="alert" role="alert">{error}<button className="button secondary" onClick={()=>void load()}>Retry</button></div>}
  {!loading&&!error&&lesson&&<><p className="eyebrow">{module?.title} · {lesson.status}</p><h1>{displayTitle(lesson.title)}</h1>
  {!!lesson.learning_objectives?.length&&!presenting&&<details className="panel"><summary>Learning objectives</summary><ul>{lesson.learning_objectives.map((o,i)=><li key={i}>{o}</li>)}</ul></details>}
  {lesson.introduction&&(lesson.introduction.startsWith('# GUIDED LESSON\n')?<GuidedLesson text={lesson.introduction} teacher script={showScript?script:undefined}/>:<LearningInstructions text={lesson.introduction} teacher/>)}
  {!presenting&&<section className="panel"><h2>Lesson activities</h2>{activities.map(a=><div className="teacher-lesson-row" key={a.id}><div><h3>{displayActivityTitle(a.title)}</h3><p>{a.is_required===false?'Extension':'Required'} · {a.status} · {a.max_score} points</p></div><div className="teacher-lesson-actions"><Link to={`/teacher/activity/${a.id}`}>Manage activity</Link><Link to={`/teacher/submissions?activity=${a.id}&tab=submitted`}>Review submissions</Link></div></div>)}</section>}</>}
 </main>
}
