import { displayTitle } from '../utils/learningContent'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ClipboardCheck, Code2, Plus } from 'lucide-react'
import { supabase } from '../lib/supabase/client'
import { useAuth } from '../features/auth/AuthProvider'
import { formatDate } from '../utils/assessment'
import type { Assessment } from '../types/assessment'
import { assessmentProgressStatus, type AssessmentProgressStatus } from '../utils/studentProgress'

// Keep superseded versions out of current student assignments while retaining review history.
const supersededQuizIds = new Set([
  'c9ecdc7f-3eb0-41bb-b2ad-74b522b051d2',
  '61ce36f1-f6fd-4363-96c8-c14e98e50f9a',
])
type SubmissionRow = { assessment_id:string; student_id:string; status:'draft'|'submitted'; submitted_at:string|null; cs_assessment_reviews?:{submission_id:string}|{submission_id:string}[]|null }
function hasReview(row:SubmissionRow) { return Array.isArray(row.cs_assessment_reviews) ? row.cs_assessment_reviews.length>0 : Boolean(row.cs_assessment_reviews) }
const studentFilters = [
  {id:'assigned',label:'Assigned'},
  {id:'in_progress',label:'In progress'},
  {id:'submitted',label:'Submitted'},
  {id:'closed',label:'Closed / history'},
] as const
const statusLabel:Record<AssessmentProgressStatus,string> = {
  assigned:'Assigned',in_progress:'In progress',submitted:'Submitted',closed:'Closed',
}
function assessmentStatus(item:Assessment,submission:SubmissionRow|undefined,now=Date.now()):AssessmentProgressStatus {
  if (supersededQuizIds.has(item.id) && submission?.status!=='submitted') return 'closed'
  return assessmentProgressStatus(item,submission,now)
}

export function AssessmentsPage() {
  const { role,session } = useAuth()
  const staff = role === 'teacher' || role === 'admin'
  const [items,setItems] = useState<Assessment[]>([])
  const [work,setWork] = useState<SubmissionRow[]>([])
  const [loading,setLoading] = useState(true)
  const [error,setError] = useState('')
  const [search,setSearch] = useState('')
  const [staffStatus,setStaffStatus] = useState('latest')
  const [studentStatus,setStudentStatus] = useState<(typeof studentFilters)[number]['id']>('assigned')

  const load = useCallback(async () => {
    if (!session?.user.id) { setLoading(false); return }
    setLoading(true); setError('')
    const [a,s] = await Promise.all([
      supabase.from('cs_assessments').select('*,cs_courses(title)').order('created_at',{ascending:false}),
      staff
        ? supabase.from('cs_assessment_submissions').select('assessment_id,student_id,status,submitted_at,cs_assessment_reviews(submission_id)')
        : supabase.from('cs_assessment_submissions').select('assessment_id,student_id,status,submitted_at,cs_assessment_reviews(submission_id)').eq('student_id',session.user.id),
    ])
    if (a.error || s.error) setError(a.error?.message ?? s.error?.message ?? 'Could not load assessments.')
    else { setItems((a.data??[]) as Assessment[]); setWork((s.data??[]) as SubmissionRow[]) }
    setLoading(false)
  },[session?.user.id,staff])

  useEffect(()=>{void load()},[load])
  const submissions = useMemo(()=>new Map(work.map(item=>[item.assessment_id,item])),[work])
  const visibleItems = items.filter(item=>{
    if (!staff) {
      const status=assessmentStatus(item,submissions.get(item.id))
      if (studentStatus==='submitted' && status!=='submitted') return false
      if (studentStatus==='closed' && status!=='closed') return false
      if (studentStatus==='assigned' && status!=='assigned') return false
      if (studentStatus==='in_progress' && status!=='in_progress') return false
    } else {
      if (staffStatus==='latest' && supersededQuizIds.has(item.id)) return false
      if (staffStatus!=='all' && staffStatus!=='latest' && item.status!==staffStatus) return false
    }
    return (staff || !supersededQuizIds.has(item.id) || studentStatus==='closed') &&
      (item.title+' '+(item.cs_courses?.title??'')).toLowerCase().includes(search.trim().toLowerCase())
  })
  const counts = useMemo(()=>Object.fromEntries(studentFilters.map(filter=>[filter.id,items.filter(item=>assessmentStatus(item,submissions.get(item.id))===filter.id).length])),[items,submissions])

  return <main className="page assessment-page assessment-center">
    <div className="page-heading"><div><p className="eyebrow">{staff?'TEACHING WORKSPACE':'YOUR LEARNING'}</p><h1>{staff?'Assessment management':'Quiz & Code'}</h1><p className="lede">{staff?'Create assessments, review submissions and return feedback.':'Find assigned assessments, continue saved work and review work you have already submitted.'}</p></div>{staff&&<Link to="/assessments/new" className="button"><Plus size={18}/> Create assessment</Link>}</div>
    <section className="assessment-banner"><ClipboardCheck size={30}/><div><h2>{staff?'One place to manage classroom assessments':'Your assessment workspace'}</h2><p>{staff?'Manage quizzes and programming assessments without losing previous submissions.':'Open an assigned assessment, continue a saved draft or review work you have already submitted.'}</p></div></section>

    <div className="assessment-center-toolbar">
      <label className="field">Search assessments<input type="search" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Assessment or course title"/></label>
      {staff&&<label className="field">Version and status<select value={staffStatus} onChange={event=>setStaffStatus(event.target.value)}><option value="latest">Latest versions</option><option value="all">All versions (including history)</option><option value="published">Published</option><option value="draft">Draft</option><option value="closed">Closed</option></select></label>}
    </div>

    {!staff&&<div className="assessment-status-tabs" role="group" aria-label="Filter assessments">
      {studentFilters.map(filter=><button type="button" key={filter.id} aria-pressed={studentStatus===filter.id} onClick={()=>setStudentStatus(filter.id)}>{filter.label}<span>{counts[filter.id]??0}</span></button>)}
    </div>}
    {!loading&&!error&&<p className="filter-summary" role="status">Showing {visibleItems.length} of {items.length} assessments</p>}
    {loading&&<p role="status">Loading assessments and submission status…</p>}
    {error&&<div className="alert" role="alert">Could not load data: {error} <button className="button compact secondary" onClick={()=>void load()}>Retry</button></div>}

    <div className="assessment-center-grid">{visibleItems.map(item=>{
      const submission=submissions.get(item.id)
      const status=staff?item.status:assessmentStatus(item,submission)
      const done=submission?.status==='submitted'
      const quizCount=item.questions.filter(question=>question.kind!=='python').length
      const pythonCount=item.questions.filter(question=>question.kind==='python').length
      const href=staff?'/assessments/'+item.id+'/review':'/assessments/'+item.id
      const action=staff?'Manage & grade':done?'View submission':status==='closed'?'Review details':status==='in_progress'?'Continue assessment':'Start assessment'
      return <article className="assessment-center-card" key={item.id}>
        <div className="assessment-center-card-top"><span className="assessment-center-icon"><ClipboardCheck size={20}/></span><span className="assessment-badge" data-status={status}>{staff?(item.status==='published'?'Published':item.status==='draft'?'Draft':'Closed'):statusLabel[status as AssessmentProgressStatus]}</span></div>
        <h2>{displayTitle(item.title)}</h2>
        <p className="assessment-course-name">{item.cs_courses?.title??'Computer Science'}</p>
        <div className="assessment-card-facts"><span>{quizCount} quiz questions</span><span>{pythonCount} Python exercises</span><span>{item.questions.reduce((sum,question)=>sum+question.points,0)} points</span></div>
        <p className="assessment-due">{item.due_at?'Due '+formatDate(item.due_at):'No due date'}</p>
        {staff&&<p className="assessment-submission-count">{work.filter(row=>row.assessment_id===item.id&&row.status==='submitted').length} submissions · {work.filter(row=>row.assessment_id===item.id&&hasReview(row)).length} graded</p>}
        {!staff&&status==='closed'&&!done&&<p className="assessment-closed-note">This assessment is no longer available to start. You can review its details.</p>}
        <Link className="button secondary assessment-card-action" to={href}>{action} <ArrowRight size={16}/></Link>
        {!staff&&done&&<Link className="text-link" to={'/assessments/'+item.id+'/answers'}>Answer key & explanations <ArrowRight size={15}/></Link>}
        {staff&&<Link to={'/assessments/'+item.id} className="text-link"><Code2 size={16}/> Preview assessment</Link>}
      </article>
    })}</div>

    {!loading&&!error&&items.length>0&&!visibleItems.length&&<div className="empty"><h2>No matching assessments</h2><p>{search?'Try another title or clear your search.':'There are no assessments in this category.'}</p><button className="button secondary" onClick={()=>{setSearch('');if(staff)setStaffStatus('latest');else setStudentStatus('assigned')}}>Clear filters</button></div>}
    {!loading&&!error&&!items.length&&<div className="empty"><ClipboardCheck/><h2>No assessments yet</h2><p>{staff?'Create an assessment with multiple-choice questions, short answers and Python exercises, then assign it to your class.':'Assessments appear here when your teacher publishes them for your course.'}</p>{staff&&<Link className="button" to="/assessments/new">Create your first assessment</Link>}</div>}
  </main>
}
