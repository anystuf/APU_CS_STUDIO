import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase/client'
import { validateQuestions } from '../utils/assessment'
import type { AssessmentQuestion } from '../types/assessment'

const courseId = 'ac79bd77-11c1-4bb0-bcfc-21bef4484785'
const sourceLessonId = '06e7624a-7ca8-44f5-b45d-a853c586f3ab'
const sourceLessonTitle = 'Final Review Quiz — Python Foundations & Algorithms (11 Dec 2026)'
const oldAssessmentId = 'ea58aa57-31cb-4411-83e6-5b9cf74d44c2'
const oldAssessmentTitle = 'Final Review Quiz — Python Foundations & Algorithms (11 Dec 2026)'
const assessmentId = 'd8f6b9a2-4a71-4f38-8b2d-9c6e5a1f7034'
const title = 'Final Review Quiz — Python Foundations & Algorithms (11 Dec 2026) | Code Edition'
const pythonQuestionIndexes = new Set([9, 13, 16, 18, 19])
type Pack = {
  instructions: string
  questions: AssessmentQuestion[]
  keys: Record<string, number>
  feedback: Record<string, unknown>
  explanations: Record<string, string>
  referenceCode: Record<string, string>
}
function obj(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid quiz file.')
  return value as Record<string, unknown>
}
function parse(value: unknown): Pack {
  const raw = obj(value)
  if (
    raw.format !== 'apu-quiz-v2' ||
    raw.course_id !== courseId ||
    raw.source_lesson_id !== sourceLessonId ||
    raw.source_lesson_title !== sourceLessonTitle ||
    raw.supersedes_assessment_id !== oldAssessmentId ||
    raw.assessment_id !== assessmentId ||
    raw.title !== title ||
    raw.duration_seconds !== 1200 ||
    raw.grace_seconds !== 0 ||
    typeof raw.instructions !== 'string' ||
    !raw.instructions.trim() ||
    raw.instructions.length > 5000 ||
    !Array.isArray(raw.questions) ||
    raw.questions.length !== 20
  ) throw new Error('Choose the prepared Code Edition teacher JSON.')
  const keySource = obj(raw.keys)
  const feedbackSource = obj(raw.feedback)
  const explanationSource = obj(raw.explanations)
  const keys: Record<string, number> = {}
  const feedback: Record<string, unknown> = {}
  const explanations: Record<string, string> = {}
  const referenceCode: Record<string, string> = {}
  const questions = raw.questions.map((item: unknown, index: number): AssessmentQuestion => {
    const q = obj(item)
    const id = 'final-review-dec11-q' + String(index + 1).padStart(2, '0')
    const expectedKind = pythonQuestionIndexes.has(index) ? 'python' : 'multiple_choice'
    if (
      q.id !== id ||
      q.kind !== expectedKind ||
      q.points !== 5 ||
      q.required !== true ||
      typeof q.prompt !== 'string' ||
      !q.prompt.trim() ||
      q.prompt.length > 10000
    ) throw new Error('Invalid question ' + (index + 1))
    const explanation = explanationSource[id]
    const teacherFeedback = feedbackSource[id]
    if (typeof explanation !== 'string' || !explanation.trim() || explanation.length > 3000 || teacherFeedback === undefined) {
      throw new Error('Missing explanation or teacher rubric for question ' + (index + 1))
    }
    explanations[id] = explanation
    feedback[id] = teacherFeedback
    if (expectedKind === 'multiple_choice') {
      const answer = keySource[id]
      if (
        typeof answer !== 'number' ||
        !Number.isInteger(answer) ||
        answer < 0 ||
        answer > 3 ||
        !Array.isArray(q.options) ||
        q.options.length !== 4 ||
        q.options.some(o => typeof o !== 'string' || !o.trim() || o.length > 2000) ||
        new Set(q.options).size !== 4 ||
        typeof teacherFeedback !== 'string'
      ) throw new Error('Invalid multiple-choice question ' + (index + 1))
      keys[id] = answer
      return { id, kind: 'multiple_choice', prompt: q.prompt, options: q.options as string[], points: 5, required: true }
    }
    const rubric = obj(teacherFeedback)
    if (
      typeof q.starter_code !== 'string' ||
      !q.starter_code.trim() ||
      q.starter_code.length > 12000 ||
      typeof q.reference_code !== 'string' ||
      !q.reference_code.trim() ||
      q.reference_code.length > 12000 ||
      rubric.type !== 'python_rubric' ||
      !Array.isArray(rubric.criteria) ||
      rubric.criteria.length < 2 ||
      typeof rubric.expected_output !== 'string' ||
      !rubric.expected_output.trim()
    ) throw new Error('Invalid Python task or rubric for question ' + (index + 1))
    referenceCode[id] = q.reference_code
    return { id, kind: 'python', prompt: q.prompt, starter_code: q.starter_code, points: 5, required: true }
  })
  const error = validateQuestions(questions, keys)
  if (error) throw new Error(error)
  if (questions.filter(q => q.kind === 'multiple_choice').length !== 15 || questions.filter(q => q.kind === 'python').length !== 5) {
    throw new Error('The quiz must contain exactly 15 multiple-choice questions and 5 Python tasks.')
  }
  return { instructions: raw.instructions, questions, keys, feedback, explanations, referenceCode }
}
function check(result: { error: { message: string } | null }, stage: string) {
  if (result.error) throw new Error(stage + ': ' + result.error.message)
}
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
      const auth = await supabase.auth.getUser()
      check(auth, 'Check session')
      if (!auth.data.user) throw new Error('Sign in with the course teacher account.')
      const [course, profile] = await Promise.all([
        supabase.from('cs_courses').select('id,teacher_id').eq('id', courseId).single(),
        supabase.from('cs_profiles').select('role').eq('id', auth.data.user.id).single(),
      ])
      check(course, 'Check course'); check(profile, 'Check role')
      if (!course.data || !profile.data || (profile.data.role !== 'admin' && (profile.data.role !== 'teacher' || course.data.teacher_id !== auth.data.user.id))) {
        throw new Error('Only the course owner or an administrator can import this quiz.')
      }
      const [source, old, existing, titleMatch] = await Promise.all([
        supabase.from('cs_lessons').select('id,title,status,assessment_id,cs_modules!inner(course_id)').eq('id', sourceLessonId).eq('cs_modules.course_id', courseId).single(),
        supabase.from('cs_assessments').select('id,title,course_id,status').eq('id', oldAssessmentId).single(),
        supabase.from('cs_assessments').select('*').eq('id', assessmentId).maybeSingle(),
        supabase.from('cs_assessments').select('id').eq('course_id', courseId).eq('title', title).maybeSingle(),
      ])
      check(source, 'Check source lesson'); check(old, 'Check previous quiz'); check(existing, 'Check revised quiz'); check(titleMatch, 'Check title')
      if (!source.data || source.data.title !== sourceLessonTitle || source.data.assessment_id !== null) {
        throw new Error('The archived source lesson does not match the prepared quiz. No changes made.')
      }
      if (!old.data || old.data.title !== oldAssessmentTitle || old.data.course_id !== courseId || !['published', 'closed'].includes(old.data.status)) {
        throw new Error('The previous quiz does not match the expected version. No changes made.')
      }
      if (titleMatch.data && titleMatch.data.id !== assessmentId) throw new Error('A different assessment already uses the revised title.')
      if (existing.data && (
        existing.data.course_id !== courseId ||
        existing.data.title !== title ||
        canonical(existing.data.questions) !== canonical(pack.questions) ||
        existing.data.instructions !== pack.instructions ||
        existing.data.duration_seconds !== 1200 ||
        existing.data.grace_seconds !== 0 ||
        existing.data.status === 'closed'
      )) throw new Error('A different revised assessment already exists. Existing work was preserved.')
      const wasPublished = existing.data?.status === 'published'
      if (!existing.data) {
        const created = await supabase.from('cs_assessments').insert({
          id: assessmentId, course_id: courseId, title, instructions: pack.instructions,
          questions: pack.questions, status: 'draft', due_at: null, duration_seconds: 1200, grace_seconds: 0,
        }).select('id').single()
        check(created, 'Create revised quiz draft')
      }
      const saved = await supabase.from('cs_assessment_keys').select('answers,feedback').eq('assessment_id', assessmentId).maybeSingle()
      check(saved, 'Check private answer key and coding rubrics')
      if (saved.data && (canonical(saved.data.answers) !== canonical(pack.keys) || canonical(saved.data.feedback) !== canonical(pack.feedback))) {
        throw new Error('The saved answer key or coding rubric differs. No overwrite was attempted.')
      }
      if (!saved.data) {
        if (wasPublished) throw new Error('Published assessment has no matching private answer key.')
        check(await supabase.from('cs_assessment_keys').insert({
          assessment_id: assessmentId, answers: pack.keys, feedback: pack.feedback,
        }), 'Save private answer key and coding rubrics')
      }
      const explanationResult = await supabase.from('cs_assessment_explanations')
        .select('question_id,explanation,reference_code').eq('assessment_id', assessmentId)
      check(explanationResult, 'Check explanations and reference solutions')
      const prior = new Map((explanationResult.data ?? []).map(row => [row.question_id, row]))
      for (const [id, row] of prior) {
        if (pack.explanations[id] !== row.explanation || (pack.referenceCode[id] ?? null) !== (row.reference_code ?? null)) {
          throw new Error('An existing explanation or reference solution differs; no overwrite was attempted.')
        }
      }
      const missing = pack.questions.filter(q => !prior.has(q.id)).map(q => ({
        assessment_id: assessmentId,
        question_id: q.id,
        explanation: pack.explanations[q.id],
        reference_code: pack.referenceCode[q.id] ?? null,
      }))
      if (missing.length) {
        if (wasPublished) throw new Error('Published quiz is missing explanations. Review it before changing anything.')
        check(await supabase.from('cs_assessment_explanations').insert(missing), 'Save explanations and reference solutions')
      }
      if (!wasPublished) {
        const published = await supabase.from('cs_assessments').update({ status: 'published' })
          .eq('id', assessmentId).eq('status', 'draft').select('id,status').single()
        check(published, 'Assign revised quiz')
        if (published.data?.status !== 'published') throw new Error('Publishing was not confirmed.')
      }
      if (old.data.status === 'published') {
        setMessage('New quiz is published. Closing the previous version…')
        const closed = await supabase.from('cs_assessments').update({ status: 'closed' })
          .eq('id', oldAssessmentId).eq('status', 'published').select('id,status').single()
        check(closed, 'Close previous quiz')
        if (closed.data?.status !== 'closed') throw new Error('New quiz is live, but closing the previous version was not confirmed.')
      }
      setCompleted(true)
      setMessage('Done: the revised quiz is assigned, the previous version is closed, and coding rubrics/reference solutions are saved.')
      await onImported()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Import failed. Re-select the same file to retry; matching records will be reused.')
    } finally { setBusy(false) }
  }
  return <details className="panel" open>
    <summary>Import revised Final Review Quiz — 15 MCQ + 5 Python tasks</summary>
    <p>Teacher only: upload the prepared JSON. Students will have a built-in Python editor and Run button for each coding task. The previous version is closed only after the revised quiz has been published successfully.</p>
    <label className="field">Teacher quiz JSON<input type="file" accept=".json,application/json" disabled={busy} onChange={async event => {
      const file = event.target.files?.[0]; setPack(null); setError(''); setMessage(''); setCompleted(false)
      if (!file) return
      setBusy(true)
      try {
        if (file.size > 1000000) throw new Error('File must be smaller than 1 MB.')
        setPack(parse(JSON.parse(await file.text())))
      } catch (cause) { setError(cause instanceof Error ? cause.message : 'Invalid file.') }
      finally { setBusy(false) }
    }}/></label>
    {pack && <>
      <h3>{title}</h3>
      <p>20 questions · 15 multiple choice + 5 Python tasks · 100 points · 20-minute timer</p>
      <p>Course: Computer Science Foundations — High School (Grades 11–12)</p>
      <details><summary>Preview all questions and starter code</summary>
        {pack.questions.map((q, i) => <section key={q.id}>
          <h4>Question {i + 1} · {q.kind === 'python' ? 'Python · 5 points' : 'Multiple choice · 5 points'}</h4>
          <pre className="review-code" style={{ whiteSpace: 'pre-wrap' }}>{q.prompt}</pre>
          {q.kind === 'multiple_choice'
            ? <ol type="A">{q.options?.map((option, j) => <li key={j}>{option}</li>)}</ol>
            : <pre className="review-code">{q.starter_code}</pre>}
        </section>)}
      </details>
      {!completed && <button className="button" type="button" disabled={busy} onClick={() => void importQuiz()}>{busy ? 'Importing…' : 'Import & assign revised quiz'}</button>}
    </>}
    {message && <p role="status">{message}</p>}
    {error && <p className="alert" role="alert">{error}</p>}
    {completed && <p><Link to={'/assessments/' + assessmentId + '/review'}>Manage & grade the revised quiz</Link></p>}
  </details>
}
