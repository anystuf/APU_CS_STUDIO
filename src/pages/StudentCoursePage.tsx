import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArrowDown, ArrowRight, BookOpen, CheckCircle2, ChevronDown, ChevronRight, ClipboardCheck, Code2, Library, Search } from 'lucide-react'
import { supabase } from '../lib/supabase/client'
import { useAuth } from '../features/auth/AuthProvider'
import type { Activity, Course, Lesson, Module } from '../types/classroom'
import { GuidedLesson, LearningInstructions } from '../components/LearningInstructions'
import { latestAttempts, type ProgressAttempt } from '../utils/lessonProgress'
import { displayActivityTitle, displayTitle } from '../utils/learningContent'
import { parseRecentLesson, recentLessonStorageKey, serializeRecentLesson } from '../utils/recentLesson'
import { activityProgressStatus } from '../utils/studentProgress'

export function StudentCoursePage() {
  const { courseId } = useParams()
  const [params] = useSearchParams()
  const { session } = useAuth()
  const userId = session?.user.id ?? ''
  const [course,setCourse] = useState<Course|null>(null)
  const [modules,setModules] = useState<Module[]>([])
  const [lessons,setLessons] = useState<Lesson[]>([])
  const [activities,setActivities] = useState<Activity[]>([])
  const [codingAttempts,setCodingAttempts] = useState<ProgressAttempt[]>([])
  const [drafts,setDrafts] = useState<string[]>([])
  const [submittedAssessments,setSubmittedAssessments] = useState<string[]>([])
  const [expandedModules,setExpandedModules] = useState<string[]>([])
  const [recentLessonId,setRecentLessonId] = useState('')
  const [loading,setLoading] = useState(true)
  const [error,setError] = useState('')
  const [search,setSearch] = useState('')

  const load = useCallback(async () => {
    if (!courseId || !userId) { setLoading(false); return }
    setLoading(true); setError('')
    try {
      const [c,m,l,a,attempts,work,assessments] = await Promise.all([
        supabase.from('cs_courses').select('*').eq('id',courseId).single(),
        supabase.from('cs_modules').select('*').eq('course_id',courseId).eq('status','published').order('position'),
        supabase.from('cs_lessons').select('*,cs_modules!inner(course_id,status),cs_assessments(id,title,status)').eq('cs_modules.course_id',courseId).eq('cs_modules.status','published').eq('status','published').order('position'),
        supabase.from('cs_activities').select('*,cs_lessons!inner(cs_modules!inner(course_id,status))').eq('cs_lessons.cs_modules.course_id',courseId).eq('cs_lessons.cs_modules.status','published').eq('status','published').order('position'),
        supabase.from('cs_activity_attempts').select('id,activity_id,student_id,status,score,submitted_at,attempt_number').eq('student_id',userId),
        supabase.from('cs_code_workspaces').select('activity_id').eq('student_id',userId),
        supabase.from('cs_assessment_submissions').select('assessment_id').eq('student_id',userId).eq('status','submitted'),
      ])
      const failed = [c,m,l,a,attempts,work,assessments].find(result=>result.error)
      if (failed?.error) throw failed.error
      setCourse(c.data as Course)
      setModules((m.data??[]) as Module[])
      setLessons((l.data??[]) as unknown as Lesson[])
      setActivities((a.data??[]) as unknown as Activity[])
      setCodingAttempts((attempts.data??[]) as ProgressAttempt[])
      setDrafts((work.data??[]).map(row=>row.activity_id))
      setSubmittedAssessments((assessments.data??[]).map(row=>row.assessment_id))
      try {
        const recent = parseRecentLesson(localStorage.getItem(recentLessonStorageKey(userId)))
        setRecentLessonId(recent?.courseId===courseId ? recent.lessonId : '')
      } catch { setRecentLessonId('') }
    } catch {
      setError('We couldn’t load this course. Check your connection. If access is restricted, ask your teacher to check your enrollment.')
    } finally { setLoading(false) }
  },[courseId,userId])

  useEffect(()=>{void load()},[load])
  const orderedModules = useMemo(()=>[...modules].sort((a,b)=>a.position-b.position),[modules])
  const available = useMemo(()=>lessons.filter(lesson=>modules.some(module=>module.id===lesson.module_id)).sort((a,b)=>{
    const am=modules.find(module=>module.id===a.module_id)?.position??0
    const bm=modules.find(module=>module.id===b.module_id)?.position??0
    return am-bm || a.position-b.position
  }),[lessons,modules])
  const selected = available.find(lesson=>lesson.id===params.get('lesson'))
  const orderedCurrent = available.find(lesson=>lesson.id===recentLessonId) ?? available[0]
  const current = orderedCurrent
  const lessonUrl = (id:string)=>'/student/course/'+courseId+'?lesson='+encodeURIComponent(id)
  const query = search.trim().toLowerCase()
  const matches = (lesson:Lesson)=>!query || (lesson.title+' '+activities.filter(activity=>activity.lesson_id===lesson.id).map(activity=>activity.title).join(' ')).toLowerCase().includes(query)
  const latest = useMemo(()=>latestAttempts(codingAttempts),[codingAttempts])
  const draftSet = useMemo(()=>new Set(drafts),[drafts])
  const passed = (activityId:string)=>latest.get(userId+':'+activityId)?.status==='passed'
  const statusFor = (activityId:string)=>activityProgressStatus(latest.get(userId+':'+activityId),draftSet.has(activityId))
  const allRequired = activities.filter(activity=>activity.is_required!==false)
  const passedRequired = allRequired.filter(activity=>passed(activity.id)).length
  const courseProgress = (moduleId:string)=>{
    const tasks = activities.filter(activity=>activity.is_required!==false && lessons.some(lesson=>lesson.id===activity.lesson_id && lesson.module_id===moduleId))
    return {total:tasks.length,passed:tasks.filter(task=>passed(task.id)).length}
  }
  const toggleModule = (id:string)=>{
    setExpandedModules(current=>current.includes(id)?current.filter(value=>value!==id):[...current,id])
  }

  useEffect(()=>{
    if (selected && courseId && userId) {
      try { localStorage.setItem(recentLessonStorageKey(userId),serializeRecentLesson(courseId,selected.id)) } catch { /* Lesson navigation still works if local storage is unavailable. */ }
    }
  },[selected?.id,courseId,userId])

  useEffect(()=>{
    if (selected) setExpandedModules([selected.module_id])
    else if (modules.length) setExpandedModules(current=>current.length?current:[modules[0]!.id])
  },[selected?.module_id,modules])

  const renderActivities = (items:Activity[]) => <ul className="student-task-list">{items.map(activity=>{
    const status=statusFor(activity.id)
    const label=status==='needs_attention'?'Needs attention':status==='in_progress'?'In progress':status==='passed'?'Passed':status==='submitted'?'Submitted':'Assigned'
    return <li key={activity.id}>
      <div><Link to={'/student/activity/'+activity.id}>{displayActivityTitle(activity.title)}</Link><p>{activity.is_required===false?'Optional exercise':'Required exercise'} · {activity.max_score} points{activity.due_at?' · Due '+new Date(activity.due_at).toLocaleDateString():''}</p></div>
      <span className="student-status" data-status={status}>{label}</span>
      <Link className="button secondary compact" aria-label={'Open '+displayActivityTitle(activity.title)} to={'/student/activity/'+activity.id}>{status==='assigned'?'Start':'Open'}</Link>
    </li>
  })}</ul>

  const relationAssessment = (lesson:Lesson)=>{
    const value=lesson.cs_assessments
    return Array.isArray(value)?value[0]:value
  }

  return <main className="page course-workspace student-course">
    <Link className="studio-breadcrumb" to={selected?'/student/course/'+courseId:'/student'}><ArrowRight className="breadcrumb-back" size={15}/>{selected?'Course overview':'My learning'}</Link>
    <header className="student-course-heading">
      <div><p className="eyebrow">{selected?'LESSON WORKSPACE':'LEARNING LIBRARY'}</p><h1>{selected?displayTitle(selected.title):course?displayTitle(course.title):loading?'Loading course…':'Course unavailable'}</h1>
      {course&&!selected&&<p className="lede">{course.description}</p>}
      {selected&&<p className="lede">{course&&displayTitle(course.title)} · {displayTitle(modules.find(module=>module.id===selected.module_id)?.title??'Module')}</p>}</div>
      {!selected&&<Link className="button secondary" to="/assessments"><ClipboardCheck size={17}/> Quiz & Code</Link>}
    </header>

    {loading&&<p role="status">Loading published lessons and your saved progress…</p>}
    {error&&<div className="alert" role="alert">{error}<button className="button secondary" onClick={()=>void load()}>Retry loading</button></div>}
    {!loading&&!error&&<>
      {params.has('lesson')&&!selected&&<p className="alert" role="alert">That lesson is unavailable. Choose another published lesson below.</p>}
      {!selected&&<>
        <div className="student-course-summary">
          <article><strong>{available.length}</strong><span>Published lessons</span></article>
          <article><strong>{orderedModules.length}</strong><span>Published modules</span></article>
          <article><strong>{allRequired.length?passedRequired+'/'+allRequired.length:'—'}</strong><span>Required coding exercises passed</span></article>
        </div>
        {current&&!query&&<section className="student-course-feature">
          <div><span className="student-kicker">{recentLessonId===current.id?'PICK UP WHERE YOU LEFT OFF':'START HERE'}</span><p>{displayTitle(modules.find(module=>module.id===current.module_id)?.title??'Course module')}</p><h2>{displayTitle(current.title)}</h2><p>Open the lesson, work through the examples and complete its published activities.</p><Link className="button" to={lessonUrl(current.id)}>{recentLessonId===current.id?'Continue lesson':'Start lesson'} <ArrowRight size={17}/></Link></div>
          <BookOpen size={32}/>
        </section>}
        <div className="student-course-toolbar">
          <label className="field"><span><Search size={15}/> Find a lesson or activity</span><input type="search" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Search published lessons"/></label>
          <p role="status">{available.filter(matches).length} of {available.length} lessons</p>
        </div>
        <div className="student-module-list">{orderedModules.map((module,index)=>{
          const moduleLessons=available.filter(lesson=>lesson.module_id===module.id&&matches(lesson))
          if(!moduleLessons.length)return null
          const isOpen=expandedModules.includes(module.id)
          const progress=courseProgress(module.id)
          const moduleActivities=activities.filter(activity=>moduleLessons.some(lesson=>lesson.id===activity.lesson_id))
          return <section className="student-module-card" key={module.id}>
            <button type="button" className="student-module-toggle" aria-expanded={isOpen} aria-controls={'module-content-'+module.id} onClick={()=>toggleModule(module.id)}>
              <span className="student-module-number">{String(index+1).padStart(2,'0')}</span>
              <span className="student-module-title"><strong>{displayTitle(module.title)}</strong><small>{module.description||moduleLessons.length+' published lessons'}</small></span>
              <span className="student-module-meta">{progress.total?progress.passed+'/'+progress.total+' exercises passed':moduleLessons.length+' lessons'}</span>
              {isOpen?<ChevronDown size={19}/>:<ChevronRight size={19}/>}
            </button>
            {progress.total>0&&<div className="student-progress-track module-progress" role="progressbar" aria-label={displayTitle(module.title)+' required coding exercises passed'} aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.passed}><span style={{width:(progress.passed/progress.total*100)+'%'}}/></div>}
            {isOpen&&<div className="student-module-content" id={'module-content-'+module.id}>{moduleLessons.map((lesson,lessonIndex)=>{
              const tasks=moduleActivities.filter(activity=>activity.lesson_id===lesson.id)
              const required=tasks.filter(activity=>activity.is_required!==false)
              const extension=tasks.filter(activity=>activity.is_required===false)
              const assessment=relationAssessment(lesson)
              const requiredPassed=required.filter(activity=>passed(activity.id)).length
              return <article className="student-module-lesson" key={lesson.id}>
                <div className="student-lesson-order">{String(lessonIndex+1).padStart(2,'0')}</div>
                <div className="student-module-lesson-copy"><h3>{displayTitle(lesson.title)}</h3>{lesson.learning_objectives?.[0]&&<p>{lesson.learning_objectives[0]}</p>}<small>{required.length?requiredPassed+'/'+required.length+' required exercises passed':tasks.length?tasks.length+' optional exercises':'Reading lesson'}{assessment&&assessment.status!=='draft'?' · Assessment available':''}</small></div>
                <Link className="button secondary compact" to={lessonUrl(lesson.id)}>Open lesson <ArrowRight size={15}/></Link>
              </article>
            })}</div>}
          </section>
        })}</div>
        {!available.filter(matches).length&&<div className="empty"><h2>No matching lessons</h2><p>Try another lesson or activity title.</p><button className="button secondary" onClick={()=>setSearch('')}>Clear search</button></div>}
      </>}

      {selected&&(()=>{
        const tasks=activities.filter(activity=>activity.lesson_id===selected.id)
        const required=tasks.filter(activity=>activity.is_required!==false)
        const extension=tasks.filter(activity=>activity.is_required===false)
        const requiredPassed=required.filter(activity=>passed(activity.id)).length
        const ordered=available
        const index=ordered.findIndex(lesson=>lesson.id===selected.id)
        const module=modules.find(item=>item.id===selected.module_id)
        const assessment=relationAssessment(selected)
        return <div className="student-lesson-layout">
          <aside className="student-lesson-sidebar">
            <details className="student-lesson-contents" open>
              <summary><Library size={17}/> Course contents</summary>
              <nav aria-label="Course lesson navigation">{orderedModules.map(item=>{
                const entries=ordered.filter(lesson=>lesson.module_id===item.id)
                if(!entries.length)return null
                return <div className="student-lesson-nav-group" key={item.id}><strong>{displayTitle(item.title)}</strong>{entries.map(lesson=><Link key={lesson.id} to={lessonUrl(lesson.id)} aria-current={lesson.id===selected.id?'page':undefined}>{lesson.id===selected.id?<span className="student-current-dot"/>:<span className="student-nav-dot"/>}{displayTitle(lesson.title)}</Link>)}</div>
              })}</nav>
            </details>
            <section className="student-lesson-progress-panel"><p className="eyebrow">THIS LESSON</p><strong>{required.length?requiredPassed+'/'+required.length:'—'}</strong><span>Required coding exercises passed</span>{required.length>0&&<div className="student-progress-track" role="progressbar" aria-label="Required exercises passed" aria-valuemin={0} aria-valuemax={required.length} aria-valuenow={requiredPassed}><span style={{width:(requiredPassed/required.length*100)+'%'}}/></div>}<small>{tasks.length} published activities</small></section>
          </aside>
          <div className="student-lesson-main">
            <section className="student-lesson-intro"><p className="eyebrow">{displayTitle(module?.title??'Course module')}</p><h2>{displayTitle(selected.title)}</h2>{!!selected.learning_objectives?.length&&<div className="lesson-goals"><h3>Learning objectives</h3><ul>{selected.learning_objectives.map((objective,i)=><li key={i}>{objective}</li>)}</ul></div>}</section>
            {selected.introduction&&(selected.introduction.startsWith('# GUIDED LESSON\n')?<GuidedLesson key={selected.id+':'+userId} text={selected.introduction} lessonId={selected.id} studentId={userId} coding={{required:required.length,passed:requiredPassed}}/>:<section className="student-lesson-content"><LearningInstructions text={selected.introduction}/></section>)}
            {!selected.introduction&&<p className="student-content-empty">Lesson notes have not been published for this lesson yet. Continue with the available activities or ask your teacher about the lesson materials.</p>}
            {assessment&&assessment.status!=='draft'&&<section className="student-lesson-assessment"><div><p className="eyebrow">ASSESSMENT</p><h3>{displayTitle(assessment.title)}</h3><span>{assessment.status==='closed'?'Closed assessment':submittedAssessments.includes(assessment.id)?'Submission received':'Published assessment'}</span></div><Link className="button secondary" to={'/assessments/'+assessment.id}>{submittedAssessments.includes(assessment.id)?'View submission':assessment.status==='closed'?'Review assessment':'Open assessment'}</Link></section>}
            {required.length>0&&<section className="student-lesson-activities"><div className="student-section-heading"><div><p className="eyebrow">REQUIRED WORK</p><h3>Programming exercises</h3></div><span>{requiredPassed}/{required.length} passed</span></div>{renderActivities(required)}</section>}
            {extension.length>0&&<section className="student-lesson-activities"><div className="student-section-heading"><div><p className="eyebrow">OPTIONAL PRACTICE</p><h3>Extension exercises</h3></div></div>{renderActivities(extension)}</section>}
            {!tasks.length&&<p className="student-content-empty">No coding activities are published in this lesson yet.</p>}
            <nav className="studio-lesson-nav" aria-label="Previous and next lessons">
              {ordered[index-1]&&<Link className="button secondary" to={lessonUrl(ordered[index-1]!.id)}>← Previous lesson</Link>}
              <Link className="button secondary" to={'/student/course/'+courseId}>All lessons</Link>
              {ordered[index+1]&&<Link className="button" to={lessonUrl(ordered[index+1]!.id)}>Next lesson <ArrowRight size={16}/></Link>}
            </nav>
          </div>
        </div>
      })()}
    </>}
  </main>
}
