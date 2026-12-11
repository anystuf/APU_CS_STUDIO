import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowRight, BookOpen, CalendarDays, CheckCircle2, ClipboardCheck, Code2, FileText, Library, Users } from 'lucide-react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../features/auth/AuthProvider'
import { supabase } from '../lib/supabase/client'
import { displayTitle } from '../utils/learningContent'
import type { Activity, Course, TeacherFeedback } from '../types/classroom'
import { latestAttempts, type ProgressAttempt } from '../utils/lessonProgress'
import { activityProgressStatus, assessmentProgressStatus, type ActivityProgressStatus, type AssessmentProgressStatus } from '../utils/studentProgress'
import { parseRecentLesson, recentLessonStorageKey } from '../utils/recentLesson'
import { isSupersededAssessment } from '../utils/assessmentVisibility'

export function HomePage() { const { role } = useAuth(); return <Navigate to={role === 'student' ? '/student' : '/teacher'} replace/> }

type DashboardLesson = { id:string; title:string; module_id:string; position:number; cs_modules:{course_id:string;title:string;position:number}|{course_id:string;title:string;position:number}[] }
type DashboardActivity = Pick<Activity,'id'|'title'|'due_at'|'is_required'|'max_score'|'status'> & { cs_lessons:{id:string;title:string;cs_modules:{course_id:string;title:string}|{course_id:string;title:string}[]}|{id:string;title:string;cs_modules:{course_id:string;title:string}|{course_id:string;title:string}[]}[] }
type DashboardAssessment = { id:string; title:string; course_id:string; status:string; due_at:string|null; questions:{kind:string}[]; cs_courses:{title:string}|{title:string}[] }
type DashboardSubmission = { assessment_id:string; status:string; submitted_at:string|null; updated_at:string }
type DashboardWorkItem = { id:string; title:string; courseTitle:string; kind:'activity'|'assessment'; dueAt:string|null; status:ActivityProgressStatus|AssessmentProgressStatus; href:string; detail:string }

function one<T>(value:T|T[]|null|undefined):T|undefined { return Array.isArray(value) ? value[0] : value ?? undefined }
function dueLabel(value:string|null) {
  if (!value) return 'No due date'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Date not set' : date.toLocaleDateString(undefined,{month:'short',day:'numeric'})
}
const workStatusLabel:Record<DashboardWorkItem['status'],string> = {
  assigned:'Assigned',in_progress:'In progress',submitted:'Submitted',passed:'Passed',needs_attention:'Needs attention',closed:'Closed',
}
const dashboardFilters = [
  {id:'assigned',label:'Assigned'},
  {id:'in_progress',label:'In progress'},
  {id:'submitted',label:'Submitted'},
  {id:'needs_attention',label:'Needs attention'},
  {id:'closed',label:'Closed / history'},
] as const

export function StudentDashboard() {
  const { session } = useAuth()
  const userId = session?.user.id ?? ''
  const [studentName,setStudentName] = useState('')
  const [courses,setCourses] = useState<Course[]>([])
  const [lessons,setLessons] = useState<DashboardLesson[]>([])
  const [activities,setActivities] = useState<DashboardActivity[]>([])
  const [attempts,setAttempts] = useState<ProgressAttempt[]>([])
  const [draftIds,setDraftIds] = useState<string[]>([])
  const [assessments,setAssessments] = useState<DashboardAssessment[]>([])
  const [submissions,setSubmissions] = useState<DashboardSubmission[]>([])
  const [conceptAttempts,setConceptAttempts] = useState(0)
  const [feedback,setFeedback] = useState<TeacherFeedback[]>([])
  const [currentLesson,setCurrentLesson] = useState<{id:string;title:string;courseId:string;courseTitle:string;moduleTitle:string}|null>(null)
  const [currentIsRecent,setCurrentIsRecent] = useState(false)
  const [workFilter,setWorkFilter] = useState<(typeof dashboardFilters)[number]['id']>('assigned')
  const [loading,setLoading] = useState(true)
  const [error,setError] = useState('')

  const load = useCallback(async () => {
    if (!userId) { setLoading(false); return }
    setLoading(true); setError('')
    try {
      const courseResult = await supabase.from('cs_courses').select('*,cs_enrollments!inner(student_id)').eq('cs_enrollments.student_id',userId).eq('status','published').order('created_at',{ascending:false})
      if (courseResult.error) throw courseResult.error
      const enrolled = (courseResult.data ?? []) as Course[]
      const courseIds = enrolled.map(course => course.id)
      const [profileResult,lessonResult,activityResult,attemptResult,workspaceResult,assessmentResult,submissionResult,conceptResult,feedbackResult] = await Promise.all([
        supabase.from('cs_profiles').select('full_name').eq('id',userId).maybeSingle(),
        courseIds.length ? supabase.from('cs_lessons').select('id,title,module_id,position,cs_modules!inner(course_id,title,position,status)').eq('status','published').eq('cs_modules.status','published').in('cs_modules.course_id',courseIds).order('position') : Promise.resolve({data:[],error:null}),
        courseIds.length ? supabase.from('cs_activities').select('id,title,due_at,is_required,max_score,status,cs_lessons!inner(id,title,status,cs_modules!inner(course_id,title,status))').eq('status','published').eq('cs_lessons.status','published').eq('cs_lessons.cs_modules.status','published').in('cs_lessons.cs_modules.course_id',courseIds).order('position') : Promise.resolve({data:[],error:null}),
        supabase.from('cs_activity_attempts').select('id,student_id,activity_id,status,score,submitted_at,attempt_number').eq('student_id',userId).order('submitted_at',{ascending:false}),
        supabase.from('cs_code_workspaces').select('activity_id').eq('student_id',userId),
        courseIds.length ? supabase.from('cs_assessments').select('id,title,course_id,status,due_at,questions,cs_courses!inner(title)').in('course_id',courseIds).neq('status','draft').order('created_at',{ascending:false}) : Promise.resolve({data:[],error:null}),
        supabase.from('cs_assessment_submissions').select('assessment_id,status,submitted_at,updated_at').eq('student_id',userId),
        supabase.from('cs_concept_check_attempts').select('id,lesson_id,submitted_at').eq('student_id',userId),
        supabase.from('cs_teacher_feedback').select('*,cs_activity_attempts(*,cs_activities(title))').eq('student_id',userId).order('created_at',{ascending:false}).limit(4),
      ])
      const failed = [lessonResult,activityResult,attemptResult,workspaceResult,assessmentResult,submissionResult,conceptResult,feedbackResult].find(result => result.error)
      if (failed?.error) throw failed.error
      const lessonRows = (lessonResult.data ?? []) as unknown as DashboardLesson[]
      setStudentName(profileResult.error ? '' : profileResult.data?.full_name ?? '')
      setCourses(enrolled); setLessons(lessonRows)
      setActivities((activityResult.data ?? []) as unknown as DashboardActivity[])
      const attemptRows = (attemptResult.data ?? []) as ProgressAttempt[]
      setAttempts(attemptRows)
      setDraftIds((workspaceResult.data ?? []).map(row => row.activity_id))
      setAssessments((assessmentResult.data ?? []) as unknown as DashboardAssessment[])
      setSubmissions((submissionResult.data ?? []) as DashboardSubmission[])
      setConceptAttempts(conceptResult.data?.length ?? 0)
      setFeedback((feedbackResult.data ?? []) as TeacherFeedback[])

      let recent = null
      try { recent = parseRecentLesson(localStorage.getItem(recentLessonStorageKey(userId))) } catch { /* Recent lesson is an optional on-device convenience. */ }
      const sortedLessons = [...lessonRows].sort((a,b) => {
        const am=one(a.cs_modules), bm=one(b.cs_modules)
        return (am?.position ?? 0)-(bm?.position ?? 0) || a.position-b.position
      })
      const recentMatch = recent ? lessonRows.find(lesson => lesson.id===recent.lessonId && one(lesson.cs_modules)?.course_id===recent.courseId) : undefined
      const chosen = recentMatch ?? sortedLessons[0]
      if (chosen) {
        const module = one(chosen.cs_modules)
        const course = enrolled.find(item => item.id===module?.course_id)
        setCurrentLesson(course && module ? {id:chosen.id,title:chosen.title,courseId:course.id,courseTitle:course.title,moduleTitle:module.title} : null)
        setCurrentIsRecent(Boolean(recentMatch))
      } else { setCurrentLesson(null); setCurrentIsRecent(false) }
    } catch {
      setError('We couldn’t load your learning overview. Your saved work has not been changed. Check your connection and retry.')
    } finally { setLoading(false) }
  },[userId])

  useEffect(() => { void load() },[load])

  const latest = useMemo(() => latestAttempts(attempts),[attempts])
  const draftSet = useMemo(() => new Set(draftIds),[draftIds])
  const submissionMap = useMemo(() => new Map(submissions.map(item => [item.assessment_id,item])),[submissions])
  const activityStatuses = useMemo(() => new Map(activities.map(activity => [
    activity.id,
    activityProgressStatus(latest.get(userId+':'+activity.id),draftSet.has(activity.id)),
  ] as const)),[activities,draftSet,latest,userId])

  const workItems = useMemo(() => {
    const items:DashboardWorkItem[] = activities.map(activity => {
      const lesson = one(activity.cs_lessons)
      const module = one(lesson?.cs_modules)
      const course = courses.find(item => item.id===module?.course_id)
      const status = activityStatuses.get(activity.id) ?? 'assigned'
      return {id:activity.id,title:activity.title,courseTitle:course?.title ?? 'Course',kind:'activity',dueAt:activity.due_at ?? null,status,href:'/student/activity/'+activity.id,detail:(activity.is_required===false?'Optional exercise':'Required exercise')+' · '+activity.max_score+' points'}
    })
    for (const assessment of assessments) {
      const submission = submissionMap.get(assessment.id)
      const status = isSupersededAssessment(assessment.id) && submission?.status!=='submitted' ? 'closed' : assessmentProgressStatus(assessment,submission)
      const course = one(assessment.cs_courses)
      const quizCount = (assessment.questions ?? []).filter(question => question.kind!=='python').length
      const pythonCount = (assessment.questions ?? []).filter(question => question.kind==='python').length
      items.push({id:assessment.id,title:assessment.title,courseTitle:course?.title ?? 'Course',kind:'assessment',dueAt:assessment.due_at, status,href:'/assessments/'+assessment.id,detail:quizCount+' quiz questions · '+pythonCount+' Python exercises'})
    }
    return items.sort((a,b) => {
      if (!a.dueAt && !b.dueAt) return a.title.localeCompare(b.title)
      if (!a.dueAt) return 1
      if (!b.dueAt) return -1
      return new Date(a.dueAt).getTime()-new Date(b.dueAt).getTime()
    })
  },[activities,activityStatuses,assessments,courses,submissionMap])

  const visibleWork = workItems.filter(item => {
    if (workFilter==='submitted') return item.status==='submitted'||item.status==='passed'
    return item.status===workFilter
  })
  const required = activities.filter(activity => activity.is_required!==false)
  const passedRequired = required.filter(activity => activityStatuses.get(activity.id)==='passed').length
  const submittedAssessments = assessments.filter(assessment => submissionMap.get(assessment.id)?.status==='submitted').length
  const completedCourseCount = courses.length
  const courseLessonCount = lessons.length

  return <main className="page student-dashboard">
    <header className="student-dashboard-heading">
      <div><p className="eyebrow">MY LEARNING</p><h1>{studentName.trim() ? 'Welcome back, '+studentName.trim().split(/\\s+/)[0] : 'Welcome back'}</h1><p className="lede">Your courses, upcoming work and learning progress in one place.</p></div>
      <Link className="button" to={currentLesson ? '/student/course/'+currentLesson.courseId+'?lesson='+encodeURIComponent(currentLesson.id) : '/python-ide'}>{currentLesson ? 'Continue learning' : 'Open Python IDE'} <ArrowRight size={17}/></Link>
    </header>
    {loading && <p role="status">Loading your learning overview…</p>}
    {error && <div className="alert" role="alert">{error}<button className="button secondary" onClick={() => void load()}>Retry</button></div>}
    {!loading && !error && <>
      {currentLesson && <section className="student-continue-card">
        <div className="student-continue-copy"><span className="student-kicker">{currentIsRecent?'PICK UP WHERE YOU LEFT OFF':'START LEARNING'}</span><p className="student-course-context">{displayTitle(currentLesson.courseTitle)} · {displayTitle(currentLesson.moduleTitle)}</p><h2>{displayTitle(currentLesson.title)}</h2><p>{currentIsRecent?'Continue the lesson you last opened on this device.':'Start with the first published lesson in your course.'}</p><Link className="button" to={'/student/course/'+currentLesson.courseId+'?lesson='+encodeURIComponent(currentLesson.id)}>{currentIsRecent?'Continue lesson':'Start lesson'} <ArrowRight size={17}/></Link></div>
        <div className="student-continue-icon"><BookOpen size={34}/></div>
      </section>}
      <section className="student-progress-section" aria-labelledby="student-progress-title">
        <div className="student-section-heading"><div><p className="eyebrow">YOUR PROGRESS</p><h2 id="student-progress-title">Learning at a glance</h2></div></div>
        <div className="student-progress-grid">
          <article className="student-progress-card"><span className="student-progress-icon"><CheckCircle2 size={19}/></span><strong>{required.length ? passedRequired+'/'+required.length : '—'}</strong><span>Required coding exercises passed</span></article>
          <article className="student-progress-card"><span className="student-progress-icon"><ClipboardCheck size={19}/></span><strong>{submittedAssessments+'/'+assessments.length}</strong><span>Assessments submitted</span></article>
          <article className="student-progress-card"><span className="student-progress-icon"><FileText size={19}/></span><strong>{conceptAttempts}</strong><span>Concept-check attempts</span></article>
          <article className="student-progress-card"><span className="student-progress-icon"><Library size={19}/></span><strong>{completedCourseCount}</strong><span>Enrolled courses · {courseLessonCount} published lessons</span></article>
        </div>
      </section>

      <section className="student-work-section" aria-labelledby="student-work-title">
        <div className="student-section-heading"><div><p className="eyebrow">STAY ON TRACK</p><h2 id="student-work-title">Assignments & assessments</h2></div><Link className="text-link" to="/assessments">Assessment center <ArrowRight size={15}/></Link></div>
        <div className="student-work-filters" role="group" aria-label="Filter assigned work">
          {dashboardFilters.map(filter => <button type="button" key={filter.id} aria-pressed={workFilter===filter.id} onClick={()=>setWorkFilter(filter.id)}>{filter.label}<span>{workItems.filter(item=>filter.id==='submitted'?item.status==='submitted'||item.status==='passed':item.status===filter.id).length}</span></button>)}
        </div>
        {visibleWork.length ? <ul className="student-work-list">{visibleWork.slice(0,5).map(item => <li className="student-work-item" key={item.kind+':'+item.id}>
          <div className="student-work-kind">{item.kind==='assessment'?<ClipboardCheck size={18}/>:<Code2 size={18}/>}</div>
          <div className="student-work-copy"><strong>{displayTitle(item.title)}</strong><span>{displayTitle(item.courseTitle)} · {item.detail}</span><small><CalendarDays size={13}/> {item.dueAt ? 'Due '+dueLabel(item.dueAt) : 'No due date'}</small></div>
          <span className="student-status" data-status={item.status}>{workStatusLabel[item.status]}</span>
          <Link className="button secondary compact" to={item.href}>{item.status==='assigned'?'Open':item.status==='closed'?'Review':'Continue'}</Link>
        </li>)}</ul> : <div className="student-empty-work"><CheckCircle2 size={21}/><p>{workFilter==='assigned'?'No new work is assigned right now.':workFilter==='in_progress'?'You have no work in progress.':workFilter==='submitted'?'No submissions to review yet.':workFilter==='needs_attention'?'No coding exercises need another look.':'No closed assessments in your course history.'}</p></div>}
      </section>

      <section className="student-courses-section" aria-labelledby="student-courses-title">
        <div className="student-section-heading"><div><p className="eyebrow">YOUR CLASSES</p><h2 id="student-courses-title">My learning</h2></div></div>
        {courses.length ? <div className="student-course-grid">{courses.map(course => {
          const courseLessons = lessons.filter(lesson => one(lesson.cs_modules)?.course_id===course.id)
          const courseActivities = activities.filter(activity => one(one(activity.cs_lessons)?.cs_modules)?.course_id===course.id)
          const courseRequired = courseActivities.filter(activity => activity.is_required!==false)
          const coursePassed = courseRequired.filter(activity => activityStatuses.get(activity.id)==='passed').length
          const moduleCount = new Set(courseLessons.map(lesson=>lesson.module_id)).size
          return <article className="student-course-card" key={course.id}>
            <div className="student-course-card-top"><span className="student-course-symbol"><BookOpen size={21}/></span><span className="student-course-tag">{moduleCount} {moduleCount===1?'module':'modules'}</span></div>
            <h3>{displayTitle(course.title)}</h3><p>{course.description || 'Explore the published lessons and practice activities in this course.'}</p>
            <div className="student-course-meta"><span>{courseLessons.length} published lessons</span><span>{courseRequired.length ? coursePassed+'/'+courseRequired.length+' required exercises passed' : 'No required coding exercises yet'}</span></div>
            {courseRequired.length>0&&<div className="student-progress-track" role="progressbar" aria-label={displayTitle(course.title)+' required coding exercises passed'} aria-valuemin={0} aria-valuemax={courseRequired.length} aria-valuenow={coursePassed}><span style={{width:(coursePassed/courseRequired.length*100)+'%'}}/></div>}
            <Link className="text-link" to={'/student/course/'+course.id}>Open course <ArrowRight size={16}/></Link>
          </article>
        })}</div> : <div className="empty"><BookOpen/><h2>You’re not enrolled in a course yet</h2><p>Ask your teacher to add you to a course. You can practice Python while you wait.</p><Link className="button" to="/python-ide">Practice Python</Link></div>}
      </section>

      <section className="student-quick-access" aria-labelledby="student-quick-title"><div className="student-section-heading"><div><p className="eyebrow">QUICK ACCESS</p><h2 id="student-quick-title">Learning tools</h2></div></div>
        <div className="student-quick-grid">
          {courses[0]&&<Link className="student-quick-card" to={'/student/course/'+courses[0].id}><Library/><span><strong>Course materials</strong><small>Browse your published lessons</small></span><ArrowRight/></Link>}
          <Link className="student-quick-card" to="/python-ide"><Code2/><span><strong>Python IDE</strong><small>Experiment and save your code</small></span><ArrowRight/></Link>
          <Link className="student-quick-card" to="/assessments"><ClipboardCheck/><span><strong>Quiz & Code</strong><small>Open assigned assessments</small></span><ArrowRight/></Link>
          <Link className="student-quick-card" to="/help"><FileText/><span><strong>Learning resources</strong><small>Guides and platform help</small></span><ArrowRight/></Link>
        </div>
      </section>
      {feedback.length>0&&<section className="feedback-section"><div className="student-section-heading"><div><p className="eyebrow">FEEDBACK</p><h2>From your teacher</h2></div></div>{feedback.map(item=><article className="feedback-card" key={item.id}><h3>{item.cs_activity_attempts?.cs_activities?.title??'Recent activity'}</h3><p>{item.comment}</p><time dateTime={item.created_at}>{new Date(item.created_at).toLocaleDateString()}</time></article>)}</section>}
    </>}
  </main>
}

export function TeacherDashboard() {
  const [counts, setCounts] = useState<{ students: number; courses: number; work: number } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const [s, c, w] = await Promise.all([
        supabase.from('cs_profiles').select('id', { count: 'exact', head: true }).eq('role', 'student'),
        supabase.from('cs_courses').select('id', { count: 'exact', head: true }),
        supabase.from('cs_code_workspaces').select('id', { count: 'exact', head: true }),
      ])
      if (s.error || c.error || w.error) throw s.error ?? c.error ?? w.error
      setCounts({ students: s.count ?? 0, courses: c.count ?? 0, work: w.count ?? 0 })
    } catch { setError('We couldn’t load the classroom overview. Your courses and student work have not been changed. Check your connection and retry.') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])
  return <main className="page"><p className="eyebrow">CLASS OVERVIEW</p><h1>Your Classroom</h1><p className="lede">Plan lessons, assign work, and give students useful feedback.</p>
    {loading && <p role="status">Loading classroom overview…</p>}
    {error && <div className="alert" role="alert">{error}<button className="button secondary" onClick={() => void load()}>Retry loading</button></div>}
    {counts && !loading && !error && <><div className="stat-grid"><article className="stat"><Users aria-hidden="true"/><strong>{counts.students}</strong><span>Visible student accounts</span></article><article className="stat"><BookOpen aria-hidden="true"/><strong>{counts.courses}</strong><span>Courses you can manage</span></article><article className="stat"><Code2 aria-hidden="true"/><strong>{counts.work}</strong><span>Saved course workspaces</span></article></div><p className="filter-summary">Counts reflect your account permissions. Saved workspaces are drafts, not a count of submitted assignments.</p></>}
    <div className="dashboard-actions">
      <Link className="action-card" to="/teacher/courses"><BookOpen aria-hidden="true"/><div><h2>Manage courses</h2><p>Organize lessons, create activities, and manage your roster.</p></div><ArrowRight aria-hidden="true"/></Link>
      <Link className="action-card" to="/assessments"><ClipboardCheck aria-hidden="true"/><div><h2>Manage assessments</h2><p>Assign quizzes and coding assessments, then grade submissions.</p></div><ArrowRight aria-hidden="true"/></Link>
      <Link className="action-card" to="/teacher/submissions"><Code2 aria-hidden="true"/><div><h2>Review course activity code</h2><p>Review saved exercise code and submitted attempts.</p></div><ArrowRight aria-hidden="true"/></Link>
      <Link className="action-card" to="/teacher/workspaces"><Users aria-hidden="true"/><div><h2>Review IDE workspaces</h2><p>See Python files students saved from the standalone IDE.</p></div><ArrowRight aria-hidden="true"/></Link>
    </div><section className="panel dashboard-guide"><h2>Before assigning a new activity</h2><p>Publish its course, unit, and lesson; review the instructions and tests; then publish the activity. Archive content to hide it while keeping student work. <Link to="/help">Read the classroom guide →</Link></p></section>
  </main>
}

export function Placeholder({ title }: { title: string }) {
  return <main className="page"><p className="eyebrow">CS STUDIO</p><h1>{title === 'Page not found' ? 'We couldn’t find that page' : title}</h1>{title === 'Page not found' && <><p className="lede">The link may be outdated, or the page may have moved. Return to your dashboard to find your course or activity.</p><Link className="button link-button" to="/">Back to dashboard <ArrowRight size={18}/></Link></>}</main>
}
