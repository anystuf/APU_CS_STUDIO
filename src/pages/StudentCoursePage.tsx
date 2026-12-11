import { useCallback, useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase/client'
import { useAuth } from '../features/auth/AuthProvider'
import type { Activity, Course, Lesson, Module } from '../types/classroom'
import { GuidedLesson, LearningInstructions } from '../components/LearningInstructions'
import { latestAttempts,type ProgressAttempt } from '../utils/lessonProgress'
import { displayActivityTitle, displayTitle } from '../utils/learningContent'

export function StudentCoursePage() {
  const { courseId } = useParams()
  const [params] = useSearchParams()
  const { session } = useAuth()
  const [course, setCourse] = useState<Course | null>(null)
  const [modules, setModules] = useState<Module[]>([])
  const [lessons, setLessons] = useState<Lesson[]>([])
  const [activities, setActivities] = useState<Activity[]>([])
  const [codingAttempts,setCodingAttempts]=useState<ProgressAttempt[]>([])
  const [submitted, setSubmitted] = useState<string[]>([])
  const [assessmentDone, setAssessmentDone] = useState<string[]>([])
  const [drafts, setDrafts] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const [c, m, l, a, attempts, work, assessments] = await Promise.all([
        supabase.from('cs_courses').select('*').eq('id', courseId!).single(),
        supabase.from('cs_modules').select('*').eq('course_id', courseId!).eq('status', 'published').order('position'),
        supabase.from('cs_lessons').select('*,cs_modules!inner(course_id),cs_assessments(id,title,status)').eq('cs_modules.course_id', courseId!).eq('status', 'published').order('position'),
        supabase.from('cs_activities').select('*,cs_lessons!inner(cs_modules!inner(course_id))').eq('cs_lessons.cs_modules.course_id', courseId!).eq('status', 'published').order('position'),
        supabase.from('cs_activity_attempts').select('id,activity_id,student_id,status,score,submitted_at,attempt_number').eq('student_id', session!.user.id),
        supabase.from('cs_code_workspaces').select('activity_id').eq('student_id', session!.user.id),
        supabase.from('cs_assessment_submissions').select('assessment_id').eq('student_id', session!.user.id).eq('status', 'submitted'),
      ])
      const failed = [c, m, l, a, attempts, work, assessments].find(result => result.error)
      if (failed?.error) throw failed.error
      setCourse(c.data); setModules(m.data ?? []); setLessons((l.data ?? []) as unknown as Lesson[])
      setActivities((a.data ?? []) as unknown as Activity[])
      setCodingAttempts((attempts.data??[]) as ProgressAttempt[]); setSubmitted((attempts.data ?? []).map(row => row.activity_id)); setDrafts((work.data ?? []).map(row => row.activity_id))
      setAssessmentDone((assessments.data ?? []).map(row => row.assessment_id))
    } catch { setError('We couldn’t load this course. Check your connection. If access is restricted, ask your teacher to check your enrollment.') }
    finally { setLoading(false) }
  }, [courseId, session])
  useEffect(() => { void load() }, [load])
  const query = search.trim().toLowerCase()
  const guided = lessons.filter(l => l.introduction?.startsWith('# GUIDED LESSON\n') && modules.some(m => m.id === l.module_id)).sort((a,b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))
  const available=lessons.filter(l=>modules.some(m=>m.id===l.module_id))
  const selected=available.find(l=>l.id===params.get('lesson'))
  const current=guided[0]??available[0]
  const lessonUrl=(id:string)=>`/student/course/${courseId}?lesson=${encodeURIComponent(id)}`
  const orderedModules = [...modules].sort((a,b)=>a.position-b.position)
  const matches = (lesson: Lesson) => !query || `${lesson.title} ${activities.filter(a => a.lesson_id === lesson.id).map(a => a.title).join(' ')}`.toLowerCase().includes(query)
  const latest=latestAttempts(codingAttempts)
  const passed=(id:string)=>latest.get(session?.user.id+':'+id)?.status==='passed'
  const links = (items: Activity[]) => <ul className="student-task-list">{items.map(activity => {
    const attempt = latest.get(session?.user.id+':'+activity.id)
    const status = passed(activity.id) ? 'Passed' : attempt?.status === 'failed' ? 'Needs attention' : submitted.includes(activity.id) ? 'Submitted' : drafts.includes(activity.id) ? 'Draft saved' : 'Not started'
    return <li key={activity.id}><div><Link to={`/student/activity/${activity.id}`}>{displayActivityTitle(activity.title)}</Link><p>{activity.max_score} points{activity.due_at ? ` · Due ${new Date(activity.due_at).toLocaleString()}` : ''}</p></div><span className={`assessment-badge ${status === 'Submitted'||status==='Passed' ? 'submitted' : ''}`}>{status}</span><Link className="button secondary compact" aria-label={`Open ${displayActivityTitle(activity.title)}`} to={`/student/activity/${activity.id}`}>{status === 'Not started' ? 'Start activity' : 'Open activity'}</Link></li>
  })}</ul>
  return <main className="page student-course course-workspace"><Link className="studio-breadcrumb" to={selected?`/student/course/${courseId}`:'/student'}>← {selected?'Course overview':'Dashboard'}</Link><p className="eyebrow">{selected?'LESSON WORKSPACE':'YOUR COURSE'}</p><h1>{selected?displayTitle(selected.title):course ? displayTitle(course.title) : loading ? 'Loading course…' : 'Course unavailable'}</h1>{course&&!selected&&<p className="lede">{course.description}</p>}{selected&&<p className="lede">{course&&displayTitle(course.title)} · {displayTitle(modules.find(m=>m.id===selected.module_id)?.title??'Chapter')}</p>}
    {!selected&&<label className="field course-search">Find a lesson or activity<input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Lesson or activity title"/></label>}
    {loading && <p role="status">Loading your lessons and activity status…</p>}{error && <div className="alert" role="alert">{error}<button className="button secondary" onClick={() => void load()}>Retry loading</button></div>}
    {!loading && !error && <>{params.has('lesson')&&!selected&&<p className="alert" role="alert">That lesson is unavailable. Choose another published lesson below.</p>}{!selected&&<><div className="studio-metrics"><div className="studio-metric"><strong>{available.length}</strong><span>Published lessons</span></div><div className="studio-metric"><strong>{activities.filter(a=>a.is_required!==false&&available.some(l=>l.id===a.lesson_id)&&passed(a.id)).length}/{activities.filter(a=>a.is_required!==false&&available.some(l=>l.id===a.lesson_id)).length}</strong><span>Required coding exercises passed</span></div></div>{current&&!query&&<section className="studio-feature"><p className="eyebrow">RECENT LESSON</p><h2>{displayTitle(current.title)}</h2><p>Open this lesson to review concepts, run examples and practice.</p><Link className="button" to={lessonUrl(current.id)}>Open lesson</Link></section>}<p className="filter-summary" role="status">{available.filter(matches).length} lessons match.</p></>}<div className="learning-path">{orderedModules.map(module => {
      const visibleLessons = available.filter(l=>l.module_id===module.id&&(selected?l.id===selected.id:matches(l))).sort((a,b)=>a.position-b.position)
      if (!visibleLessons.length) return null
      return <section key={module.id}>{!selected&&<h2>{displayTitle(module.title)}</h2>}{visibleLessons.map(lesson => {
        const tasks = activities.filter(a => a.lesson_id === lesson.id)
        const required = tasks.filter(a => a.is_required !== false)
        const extension = tasks.filter(a => a.is_required === false)
        const assessment = lesson.cs_assessments
        if(!selected)return <article className="studio-lesson-card" key={lesson.id}><div><h3>{displayTitle(lesson.title)}</h3><p>{required.filter(a=>passed(a.id)).length}/{required.length} required coding exercises passed{assessment&&assessment.status!=='draft'?' · Assessment available':''}</p></div><Link className="button secondary compact" to={lessonUrl(lesson.id)}>Open lesson →</Link></article>
        return <article className="studio-focused-lesson" key={lesson.id} id={`lesson-${lesson.id}`}>
          {!!lesson.learning_objectives?.length && <section className="lesson-goals"><h4>What you’ll learn</h4><ul>{lesson.learning_objectives.map((objective, i) => <li key={i}>{objective}</li>)}</ul></section>}
          {lesson.introduction && (lesson.introduction.startsWith('# GUIDED LESSON\n') ? <GuidedLesson key={lesson.id+':'+session?.user.id} text={lesson.introduction} lessonId={lesson.id} studentId={session?.user.id} coding={{required:required.length,passed:required.filter(a=>passed(a.id)).length}}/> : <details className="lesson-overview"><summary>Lesson notes</summary><LearningInstructions text={lesson.introduction}/></details>)}
          {assessment && assessment.status !== 'draft' && <section className="lesson-required"><h4>Assessment</h4><p>{displayTitle(assessment.title)}</p><Link className="button compact" to={`/assessments/${assessment.id}`}>{assessmentDone.includes(assessment.id) ? 'View submission' : assessment.status === 'closed' ? 'View closed assessment' : 'Open assessment'}</Link></section>}
          {required.length > 0 && <section><h4>Programming Exercises · Required</h4>{links(required)}</section>}
          {extension.length > 0 && <section><h4>Programming Exercises · Extensions</h4><p>Additional practice after your required work.</p>{links(extension)}</section>}
          {!tasks.length && !assessment && <p className="filter-summary">Read the lesson notes. There are no coding exercises attached.</p>}
        </article>
      })}</section>
    })}</div>{!selected&&!available.filter(matches).length && <div className="empty"><h2>No matching lessons</h2><p>Try another lesson or activity title.</p><button className="button secondary" onClick={() => setSearch('')}>Clear search</button></div>}{selected&&<nav className="studio-lesson-nav" aria-label="Course lessons">{(()=>{const ordered=orderedModules.flatMap(m=>available.filter(l=>l.module_id===m.id).sort((a,b)=>a.position-b.position));const index=ordered.findIndex(l=>l.id===selected.id);return <>{ordered[index-1]&&<Link className="button secondary" to={lessonUrl(ordered[index-1]!.id)}>← Previous lesson</Link>}<Link className="button secondary" to={`/student/course/${courseId}`}>All lessons</Link>{ordered[index+1]&&<Link className="button" to={lessonUrl(ordered[index+1]!.id)}>Next lesson →</Link>}</>})()}</nav>}</>}
  </main>
}
