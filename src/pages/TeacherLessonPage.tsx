import { useCallback,useEffect,useState } from 'react'
import { Link,useParams,useSearchParams } from 'react-router-dom'
import { Monitor,ArrowLeft,ClipboardCheck,Radio } from 'lucide-react'
import { supabase } from '../lib/supabase/client'
import { GuidedLesson,LearningInstructions } from '../components/LearningInstructions'
import { displayTitle,displayActivityTitle } from '../utils/learningContent'
import type { Lesson,Module,Activity } from '../types/classroom'
import { useAuth } from '../features/auth/AuthProvider'
import { useLivePresenter } from '../features/presenter/useLivePresenter'
import { lessonScripts } from '../utils/teacherScripts'
import { ActivityPreview } from '../components/ActivityPreview'
import '../components/teacher-lessons.css'

export function TeacherLessonPage(){
 const {lessonId}=useParams()
 return <LessonView key={lessonId} lessonId={lessonId!}/>
}
function LessonView({lessonId}:{lessonId:string}){
 const [params,setParams]=useSearchParams()
 const following=params.get('follow')??''
 const {session}=useAuth()
 const syncKey='apu-lesson-tab-sync:'+session?.user.id
 const [syncTabs,setSyncTabs]=useState(()=>{try{return localStorage.getItem(syncKey)!=='off'}catch{return true}})
 useEffect(()=>{
  const receive=(event:StorageEvent)=>{if(event.storageArea===localStorage&&event.key===syncKey)setSyncTabs(event.newValue!=='off')}
  window.addEventListener('storage',receive)
  return()=>window.removeEventListener('storage',receive)
 },[syncKey])
 const live=useLivePresenter(lessonId,session?.user.id??'',following,syncTabs)
 const setTabPreference=(enabled:boolean)=>{
  setSyncTabs(enabled)
  try{localStorage.setItem(syncKey,enabled?'on':'off')}catch{/* Keep the current tab preference. */}
 }
 const presenting=!!following||params.get('present')==='1'
 const script=lessonScripts[lessonId]
 const showScript=!presenting&&!!script&&params.get('script')==='1'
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
 useEffect(()=>{if(!loading&&lesson&&params.get('exercises')==='1')document.getElementById('lesson-activities')?.scrollIntoView({block:'start'})},[loading,lesson,params])
 const visibleActivities=presenting?activities.filter(a=>a.status==='published'):activities
 const activityGroups=[{title:'Programming Exercises — Required',items:visibleActivities.filter(a=>a.is_required!==false)},{title:'Programming Exercises — Extensions',items:visibleActivities.filter(a=>a.is_required===false)}]
 return <main className={`page teacher-lesson-view${presenting?' teacher-lesson-present':''}`}>
  <div className="teacher-lesson-toolbar">{!following&&module&&<Link className="back" to={`/teacher/course/${module.course_id}`}><ArrowLeft size={16}/> Course lessons</Link>}{!following&&<button className="button secondary compact" onClick={()=>setParams(presenting?{}:{present:'1'})}><Monitor size={16}/> {presenting?'Exit presentation':'Present lesson'}</button>}{!presenting&&script&&<button className="button secondary compact" aria-pressed={showScript} onClick={toggleScript}>{showScript?'Hide teacher notes':'Teacher notes'}</button>}{!following&&visibleActivities.length>0&&<button className="button secondary compact" onClick={()=>document.getElementById('lesson-activities')?.scrollIntoView({behavior:'smooth',block:'start'})}>Programming exercises</button>}{!presenting&&module&&<Link className="button secondary compact" to={`/teacher/course/${module.course_id}/progress?lesson=${lessonId}`}><ClipboardCheck size={16}/> Student progress</Link>}{following&&<span className="presenter-status" role="status"><Radio size={16}/> {live.status||'Connecting…'}</span>}</div>
  {!following&&lesson?.introduction?.startsWith('# GUIDED LESSON\n')&&(
   <details className="lesson-sync-settings">
    <summary>Live sync settings <span className="lesson-sync-state">{syncTabs?'On':'Off'}</span></summary>
    <label className="lesson-sync-option">
     <input type="checkbox" role="switch" checked={syncTabs} onChange={event=>setTabPreference(event.target.checked)}/>
     <span>Sync duplicate lesson tabs</span>
    </label>
    <p>Open the same lesson in another tab using the same account and browser.</p>
   </details>
  )}
  {following&&!live.ready&&<p className="status" role="status">{live.ended?'The teacher ended this session.':'Waiting for the teacher’s live lesson state.'}</p>}
  {loading&&<p role="status">Loading lesson…</p>}{error&&<div className="alert" role="alert">{error}<button className="button secondary" onClick={()=>void load()}>Retry</button></div>}
  {!loading&&!error&&lesson&&(!following||live.ready)&&<><p className="eyebrow">{module?.title} · {lesson.status}</p><h1>{displayTitle(lesson.title)}</h1>
  {!!lesson.learning_objectives?.length&&!presenting&&<details className="panel"><summary>Learning objectives</summary><ul>{lesson.learning_objectives.map((o,i)=><li key={i}>{o}</li>)}</ul></details>}
  {lesson.introduction&&(lesson.introduction.startsWith('# GUIDED LESSON\n')?<GuidedLesson text={lesson.introduction} teacher script={showScript?script:undefined} presentation={live.presentation}/>:<LearningInstructions text={lesson.introduction} teacher/>)}
  {!following&&<section className="panel" id="lesson-activities"><h2>Lesson activities</h2>
  {visibleActivities.length===0&&<p>No exercises available for this lesson.</p>}
  {presenting&&visibleActivities.length>0&&<p className="status">Open an exercise to show its instructions and starter code. Worked solutions are collapsed until you choose to reveal them.</p>}
  {activityGroups.filter(group=>group.items.length>0).map(group=><section key={group.title} className="teacher-exercise-group"><h3>{group.title} ({group.items.length})</h3>{group.items.map(a=><div className="activity-preview-item" key={a.id}><div className="teacher-lesson-row"><div><h3>{displayActivityTitle(a.title)}</h3><p>{a.is_required===false?'Extension':'Required'} · {a.status} · {a.max_score} points</p></div><div className="teacher-lesson-actions">{a.activity_type==='coding'&&<Link className="button compact" to={`/teacher/activity/${a.id}/preview`}>Open teaching IDE</Link>}{!presenting&&<><Link to={`/teacher/activity/${a.id}`}>Manage activity</Link><Link to={`/teacher/submissions?activity=${a.id}&tab=submitted`}>Review submissions</Link></>}</div></div><ActivityPreview key={a.id+':'+String(presenting)} activity={a}/></div>)}</section>)}</section>}</>}
 </main>
}
