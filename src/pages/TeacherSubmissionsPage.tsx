import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CheckCircle2, Clock, Code2, MessageSquare, Save, Search } from 'lucide-react'
import { supabase } from '../lib/supabase/client'
import { useAuth } from '../features/auth/AuthProvider'
import type { Attempt, CodeWorkspace } from '../types/classroom'

type ReviewTab = 'saved' | 'submitted'

export function TeacherSubmissionsPage() {
  const [params] = useSearchParams()
  const activityId = params.get('activity')
  const studentId = params.get('student')
  const { session } = useAuth()
  const [tab, setTab] = useState<ReviewTab>(() => params.get('tab') === 'submitted' ? 'submitted' : 'saved')
  const [workspaces, setWorkspaces] = useState<CodeWorkspace[]>([])
  const [attempts, setAttempts] = useState<Attempt[]>([])
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [query, setQuery] = useState('')
  const [message, setMessage] = useState('')
  const [reviewFilter, setReviewFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [sharing, setSharing] = useState(false)
  const quickFeedback = ['Explain how you tested your solution.', 'Check boundary cases and try again.', 'Your approach is clear. Explain why it works.']
  const addFeedback = (key: string, text: string) => setDrafts(current => ({ ...current, [key]: [current[key], text].filter(Boolean).join('\n') }))

  const load = useCallback(async () => {
    setLoading(true); setLoadError('')
    try {
    let workspaceQuery = supabase.from('cs_code_workspaces').select('*,cs_profiles(full_name,email),cs_activities(title),cs_workspace_feedback(*)').order('updated_at', { ascending: false })
    let attemptQuery = supabase.from('cs_activity_attempts').select('*,cs_profiles(full_name,email),cs_activities(title),cs_teacher_feedback(*)').order('submitted_at', { ascending: false })
    if (activityId) { workspaceQuery = workspaceQuery.eq('activity_id', activityId); attemptQuery = attemptQuery.eq('activity_id', activityId) }
    if (studentId) { workspaceQuery = workspaceQuery.eq('student_id', studentId); attemptQuery = attemptQuery.eq('student_id', studentId) }
    const [workspaceResult, attemptResult] = await Promise.all([workspaceQuery, attemptQuery])
    if (workspaceResult.error || attemptResult.error) {
      setLoadError(workspaceResult.error?.message ?? attemptResult.error?.message ?? 'We couldn’t load student work. Please try again.')
      return
    }
    const workspaceRows = (workspaceResult.data ?? []) as CodeWorkspace[]
    const attemptRows = (attemptResult.data ?? []) as Attempt[]
    setWorkspaces(workspaceRows)
    setAttempts(attemptRows)
    setDrafts(Object.fromEntries([
      ...workspaceRows.map((workspace) => [`workspace-${workspace.id}`, workspace.cs_workspace_feedback?.[0]?.comment ?? '']),
      ...attemptRows.map((attempt) => [`attempt-${attempt.id}`, attempt.cs_teacher_feedback?.[0]?.comment ?? '']),
    ]))
    } catch { setLoadError('Could not load student work. Check your connection and retry.') } finally { setLoading(false) }
  }, [activityId, studentId])

  useEffect(() => { void load() }, [load])

  const saveWorkspaceReview = async (workspace: CodeWorkspace) => {
    const comment = (drafts[`workspace-${workspace.id}`] ?? '').trim()
    if (!comment) return
    const existing = workspace.cs_workspace_feedback?.[0]
    const request = existing
      ? supabase.from('cs_workspace_feedback').update({ comment, updated_at: new Date().toISOString() }).eq('id', existing.id)
      : supabase.from('cs_workspace_feedback').insert({ workspace_id: workspace.id, student_id: workspace.student_id, teacher_id: session!.user.id, comment })
    setSharing(true)
    const { error } = await request
    setSharing(false)
    setMessage(error?.message ?? 'Your feedback has been saved. The student can now see it.')
    if (!error) void load()
  }

  const saveSubmissionFeedback = async (attempt: Attempt) => {
    const comment = (drafts[`attempt-${attempt.id}`] ?? '').trim()
    if (!comment) return
    const existing = attempt.cs_teacher_feedback?.[0]
    const request = existing
      ? supabase.from('cs_teacher_feedback').update({ comment, updated_at: new Date().toISOString() }).eq('id', existing.id)
      : supabase.from('cs_teacher_feedback').insert({ attempt_id: attempt.id, student_id: attempt.student_id, teacher_id: session!.user.id, comment })
    setSharing(true)
    const { error } = await request
    setSharing(false)
    setMessage(error?.message ?? 'Your feedback has been saved. The student can now see it.')
    if (!error) void load()
  }

  const normalizedQuery = query.trim().toLowerCase()
  const matches = (student = '', activity = '') => `${student} ${activity}`.toLowerCase().includes(normalizedQuery)
  const visibleWorkspaces = workspaces.filter((workspace) => matches(workspace.cs_profiles?.full_name || workspace.cs_profiles?.email, workspace.cs_activities?.title) && (reviewFilter !== 'unreviewed' || !workspace.cs_workspace_feedback?.length))
  const visibleAttempts = attempts.filter((attempt) => matches(attempt.cs_profiles?.full_name || attempt.cs_profiles?.email, attempt.cs_activities?.title) && (reviewFilter === 'all' || (reviewFilter === 'unreviewed' ? !attempt.cs_teacher_feedback?.length : attempt.status === reviewFilter)))

  return <main className="page">
    <p className="eyebrow">STUDENT WORK</p><h1>Student work</h1>
    <p className="lede">Review students’ saved code and submitted work, then share feedback to guide their next steps.</p>
    {activityId && <p className="status">Showing work for this activity{studentId ? ' and selected student' : ''} only. <Link to={`/teacher/activity/${activityId}`}>Back to Activity</Link> · <Link to="/teacher/submissions">View All Student Work</Link></p>}
    <div className="review-toolbar">
      <div className="tabs review-tabs">
        <button className={tab === 'saved' ? 'active' : ''} aria-pressed={tab==='saved'} onClick={() => {setTab('saved');setReviewFilter('all')}}><Save size={17}/> Saved Drafts <span>{workspaces.length}</span></button>
        <button className={tab === 'submitted' ? 'active' : ''} aria-pressed={tab==='submitted'} onClick={() => {setTab('submitted');setReviewFilter('all')}}><CheckCircle2 size={17}/> Submissions <span>{attempts.length}</span></button>
      </div>
      <label className="review-status-filter">Review status<select value={reviewFilter} onChange={e=>setReviewFilter(e.target.value)}><option value="all">All work</option><option value="unreviewed">Needs feedback</option>{tab==='submitted'&&<><option value="passed">Tests passed</option><option value="failed">Tests need attention</option><option value="submitted">Submitted for review</option></>}</select></label>
      <label className="review-search"><Search size={17} aria-hidden="true"/><span className="sr-only">Search by student or activity</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by student or activity"/></label>
    </div>
    {message && <p className="status" role="status">{message}</p>}
    {loading&&<p role="status">Loading student work…</p>}
    {loadError&&<div className="alert" role="alert">{loadError} <button className="button secondary" onClick={()=>void load()}>Retry</button></div>}
    {!loading&&!loadError&&(tab === 'saved' ? <div className="submission-list">
      {visibleWorkspaces.map((workspace) => <article className="submission" key={workspace.id}>
        <div className="submission-head"><div className="avatar"><Code2/></div><div><h2>{workspace.cs_activities?.title}</h2><p>{workspace.cs_profiles?.full_name || workspace.cs_profiles?.email}</p></div><strong className="work-state">Draft</strong></div>
        <p className="work-meta">Last saved: {new Date(workspace.updated_at).toLocaleString()}</p>
        <pre>{workspace.code || '# No code entered yet'}</pre>
        <div className="feedback-box"><label htmlFor={`draft-feedback-${workspace.id}`}><MessageSquare size={17} aria-hidden="true"/> Feedback on this draft</label><div className="quick-feedback" role="group" aria-label="Feedback suggestions">{quickFeedback.map(text=><button type="button" key={text} onClick={()=>addFeedback(`workspace-${workspace.id}`,text)}>{text}</button>)}</div><textarea id={`draft-feedback-${workspace.id}`} value={drafts[`workspace-${workspace.id}`] ?? ''} onChange={(event) => setDrafts((current) => ({ ...current, [`workspace-${workspace.id}`]: event.target.value }))} placeholder="What did the student do well? What should they try next?"/><button className="button compact" disabled={sharing} onClick={() => void saveWorkspaceReview(workspace)}>Share Feedback</button></div>
      </article>)}
      {!visibleWorkspaces.length && <div className="empty"><Save/><h2>No matching saved drafts</h2><p>Students’ work will appear here after they select Save Code in an activity.</p></div>}
    </div> : <div className="submission-list">
      {visibleAttempts.map((attempt) => <article className="submission" key={attempt.id}>
        <div className="submission-head"><div className="avatar"><Code2/></div><div><h2>{attempt.cs_activities?.title}</h2><p>{attempt.cs_profiles?.full_name || attempt.cs_profiles?.email} · Attempt {attempt.attempt_number}</p></div><strong className={attempt.status === 'passed' ? 'score passed' : 'score'}>{attempt.status === 'submitted' ? 'Submitted' : `${Number(attempt.score)} points`}</strong></div>
        <pre>{attempt.code}</pre><footer>{attempt.status === 'passed' ? <CheckCircle2/> : <Clock/>}{attempt.status} · {new Date(attempt.submitted_at).toLocaleString()}</footer>
        <div className="feedback-box"><label htmlFor={`attempt-feedback-${attempt.id}`}><MessageSquare size={17} aria-hidden="true"/> Feedback on this submission</label><div className="quick-feedback" role="group" aria-label="Feedback suggestions">{quickFeedback.map(text=><button type="button" key={text} onClick={()=>addFeedback(`attempt-${attempt.id}`,text)}>{text}</button>)}</div><textarea id={`attempt-feedback-${attempt.id}`} value={drafts[`attempt-${attempt.id}`] ?? ''} onChange={(event) => setDrafts((current) => ({ ...current, [`attempt-${attempt.id}`]: event.target.value }))} placeholder="What did the student do well? What should they try next?"/><button className="button compact" disabled={sharing} onClick={() => void saveSubmissionFeedback(attempt)}>Share Feedback</button></div>
      </article>)}
      {!visibleAttempts.length && <div className="empty"><Code2/><h2>No matching submissions</h2><p>Student work will appear here after they select Submit.</p></div>}
    </div>)}
  </main>
}
