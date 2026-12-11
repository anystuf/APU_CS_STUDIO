import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase/client'
import { validateQuestions } from '../utils/assessment'
import type { AssessmentQuestion } from '../types/assessment'

const courseId = 'ac79bd77-11c1-4bb0-bcfc-21bef4484785'
const lessonId = '06e7624a-7ca8-44f5-b45d-a853c586f3ab'
const assessmentId = 'ea58aa57-31cb-4411-83e6-5b9cf74d44c2'
const title = 'Final Review Quiz — Python Foundations & Algorithms (11 Dec 2026)'
type Pack = { instructions: string; questions: AssessmentQuestion[]; keys: Record<string, number>; feedback: Record<string, string> }
function obj(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid quiz file.')
  return value as Record<string, unknown>
}
function parse(value: unknown): Pack {
  const raw = obj(value)
  if (raw.format !== 'apu-quiz-v1' || raw.course_id !== courseId || raw.source_lesson_id !== lessonId || raw.assessment_id !== assessmentId || raw.title !== title || raw.duration_seconds !== 1200 || typeof raw.instructions !== 'string' || !raw.instructions.trim() || raw.instructions.length > 5000 || !Array.isArray(raw.questions) || raw.questions.length !== 20) throw new Error('Choose the prepared Final Review Quiz teacher JSON.')
  const keySource = obj(raw.keys), feedbackSource = obj(raw.feedback)
  const keys: Record<string, number> = {}, feedback: Record<string, string> = {}
  const questions = raw.questions.map((item: unknown, index: number): AssessmentQuestion => {
    const q = obj(item)
    const id = 'final-review-dec11-q' + String(index + 1).padStart(2, '0')
    if (q.id !== id || q.kind !== 'multiple_choice' || q.points !== 5 || q.required !== true || typeof q.prompt !== 'string' || !q.prompt.trim() || q.prompt.length > 10000 || !Array.isArray(q.options) || q.options.length !== 4 || q.options.some(o => typeof o !== 'string' || !o.trim() || o.length > 2000) || new Set(q.options).size !== 4) throw new Error('Invalid question ' + (index + 1))
    const answer = keySource[id], explanation = feedbackSource[id]
    if (typeof answer !== 'number' || !Number.isInteger(answer) || answer < 0 || answer > 3 || typeof explanation !== 'string' || !explanation.trim() || explanation.length > 2000) throw new Error('Missing answer or explanation for question ' + (index + 1))
    keys[id] = answer; feedback[id] = explanation
    return { id, kind: 'multiple_choice', prompt: q.prompt, options: q.options as string[], points: 5, required: true }
  })
  const error = validateQuestions(questions, keys)
  if (error) throw new Error(error)
  return { instructions: raw.instructions, questions, keys, feedback }
}
function check(result: { error: { message: string } | null }, stage: string) { if (result.error) throw new Error(stage + ': ' + result.error.message) }
function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']'
  if (value && typeof value === 'object') {
    const row = value as Record<string, unknown>
    return '{' + Object.keys(row).sort().map(k => JSON.stringify(k) + ':' + canonical(row[k])).join(',') + '}'
  }
  return JSON.stringify(value) ?? ''
}
export function FinalQuizImport({ onImported }: { onImported: () => Promise<void> }) {
  const [pack, setPack] = useState<Pack | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [completed, setCompleted] = useState(false)
  const importQuiz = async () => {
    if (!pack || busy) return
    setBusy(true); setError(''); setMessage('')
    try {
      const auth = await supabase.auth.getUser(); check(auth, 'Check session')
      if (!auth.data.user) throw new Error('Sign in with the course teacher account.')
      const [course, profile] = await Promise.all([supabase.from('cs_courses').select('id,teacher_id').eq('id', courseId).single(), supabase.from('cs_profiles').select('role').eq('id', auth.data.user.id).single()])
      check(course, 'Check course'); check(profile, 'Check role')
      if (!course.data || !profile.data || (profile.data.role !== 'admin' && (profile.data.role !== 'teacher' || course.data.teacher_id !== auth.data.user.id))) throw new Error('Only the course owner or an administrator can import this quiz.')
      const source = await supabase.from('cs_lessons').select('id,title,status,module_id,assessment_id,cs_modules!inner(course_id)').eq('id', lessonId).eq('cs_modules.course_id', courseId).single()
      check(source, 'Check source lesson')
      if (!source.data || source.data.title !== title || source.data.assessment_id) throw new Error('Source lesson differs from the expected standalone quiz. No changes made.')
      const existing = await supabase.from('cs_assessments').select('*').eq('course_id', courseId).eq('title', title).maybeSingle()
      check(existing, 'Check existing quiz')
      if (existing.data && (existing.data.id !== assessmentId || canonical(existing.data.questions) !== canonical(pack.questions) || existing.data.instructions !== pack.instructions || existing.data.duration_seconds !== 1200 || existing.data.grace_seconds !== 0 || existing.data.status === 'closed')) throw new Error('A different assessment already exists. Existing work was preserved.')
      const wasPublished = existing.data?.status === 'published'
      if (!existing.data) {
        const created = await supabase.from('cs_assessments').insert({ id: assessmentId, course_id: courseId, title, instructions: pack.instructions, questions: pack.questions, status: 'draft', due_at: null, duration_seconds: 1200, grace_seconds: 0 }).select('id').single()
        check(created, 'Create quiz draft')
      }
      const saved = await supabase.from('cs_assessment_keys').select('answers,feedback').eq('assessment_id', assessmentId).maybeSingle()
      check(saved, 'Check private answer key')
      if (saved.data && (canonical(saved.data.answers) !== canonical(pack.keys) || canonical(saved.data.feedback) !== canonical(pack.feedback))) throw new Error('Existing answer key differs. No overwrite was attempted.')
      if (!saved.data) {
        if (wasPublished) throw new Error('Published assessment has no matching answer key.')
        check(await supabase.from('cs_assessment_keys').insert({ assessment_id: assessmentId, answers: pack.keys, feedback: pack.feedback }), 'Save private answer key')
      }
      const explanations = await supabase.from('cs_assessment_explanations').select('question_id,explanation').eq('assessment_id', assessmentId)
      check(explanations, 'Check explanations')
      const prior = new Map((explanations.data ?? []).map(row => [row.question_id, row.explanation]))
      if (Array.from(prior).some(([id, explanation]) => pack.feedback[id] !== explanation)) throw new Error('Existing explanations differ; no overwrite was attempted.')
      const missing = pack.questions.filter(q => !prior.has(q.id)).map(q => ({ assessment_id: assessmentId, question_id: q.id, explanation: pack.feedback[q.id] }))
      if (missing.length) {
        if (wasPublished) throw new Error('Published quiz is missing explanations; review before changing it.')
        check(await supabase.from('cs_assessment_explanations').insert(missing), 'Save private explanations')
      }
      if (!wasPublished) {
        const published = await supabase.from('cs_assessments').update({ status: 'published' }).eq('id', assessmentId).eq('status', 'draft').select('id,status').single()
        check(published, 'Assign quiz')
        if (published.data?.status !== 'published') throw new Error('Publishing was not confirmed.')
      }
      setMessage('Quiz published. Archiving the old lesson copy…')
      if (source.data.status !== 'archived') {
        const archived = await supabase.from('cs_lessons').update({ status: 'archived', updated_at: new Date().toISOString() }).eq('id', lessonId).is('assessment_id', null).select('id,status').single()
        check(archived, 'Archive duplicate lesson (quiz is already published)')
        if (archived.data?.status !== 'archived') throw new Error('Quiz published, but lesson archive was not confirmed.')
      }
      setCompleted(true); setMessage('Done: quiz assigned in Quiz & Code; old lesson archived.'); await onImported()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Import failed. Re-select the same file to retry; existing matching records will be reused.') }
    finally { setBusy(false) }
  }
  return <details className="panel">
    <summary>Move prepared Final Review Quiz into Quiz &amp; Code</summary>
    <p>Teacher only: import the prepared 20-question JSON with its private keys. Review the summary, then assign the quiz to the High School class. The old lesson is archived only after successful publication.</p>
    <label className="field">Teacher quiz JSON<input type="file" accept=".json,application/json" disabled={busy} onChange={async event => {
      const file = event.target.files?.[0]; setPack(null); setError(''); setMessage(''); setCompleted(false)
      if (!file) return
      setBusy(true)
      try { if (file.size > 1000000) throw new Error('File must be smaller than 1 MB.'); setPack(parse(JSON.parse(await file.text()))) }
      catch (cause) { setError(cause instanceof Error ? cause.message : 'Invalid file.') }
      finally { setBusy(false) }
    }}/></label>
    {pack && <><h3>{title}</h3><p>20 multiple-choice questions · 100 points · 20-minute timer · no grace period</p><p>Target: Computer Science Foundations - High School (Grades 11–12)</p><details><summary>Preview questions</summary>{pack.questions.map((q, i) => <section key={q.id}><h4>Question {i + 1}</h4><pre className="review-code" style={{ whiteSpace: 'pre-wrap' }}>{q.prompt}</pre><ol type="A">{q.options?.map((option, j) => <li key={j}>{option}</li>)}</ol></section>)}</details>{!completed && <button className="button" type="button" disabled={busy} onClick={() => void importQuiz()}>{busy ? 'Importing…' : 'Import & assign quiz'}</button>}</>}
    {message && <p role="status">{message}</p>}{error && <p className="alert" role="alert">{error}</p>}
    {completed && <p><Link to={'/assessments/' + assessmentId + '/review'}>Manage &amp; grade the quiz</Link></p>}
  </details>
}
