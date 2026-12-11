import { useEffect, useState } from 'react'
import { LearningInstructions } from './LearningInstructions'
import { supabase } from '../lib/supabase/client'
import type { Activity } from '../types/classroom'

type Correction = { minutes: string; summary: string; steps: string[]; solution: string; checks: string[] }
const corrections: Record<string, Correction> = {
  'c3355d75-b28c-451c-a8df-b1c87ce5da49': {
    minutes: '14:30–14:38 · 8 min',
    summary: 'Select every score at or above the threshold into a new list. Keep order, duplicates and the original list.',
    steps: ['Ask students to predict the passing scores for the provided sample.', 'Create result = [] so we have a separate list.', 'Loop through scores. Check score >= threshold, including equality.', 'Append each qualifying score to result.', 'Return result AFTER the loop. Keep the provided input/output wrapper.'],
    solution: 'def passing_scores(scores, threshold):\n    result = []\n    for score in scores:\n        if score >= threshold:\n            result.append(score)\n    return result',
    checks: ['Trace 45, 80, 60, 90, 60 at threshold 60. Expected passing: [80, 60, 90, 60].', 'Why not >? Why not return inside the loop? Why does scores remain unchanged?', 'Ask students to test an empty list and an exact-threshold score using their own inputs.']
  },
  '48c70fb6-df24-4ef8-9166-b8aa1e6b5fd2': {
    minutes: '14:38–14:44 · 6 min',
    summary: 'Count every occurrence of a target character in a string. Matching is case-sensitive.',
    steps: ['Predict the number of a characters in banana.', 'Initialize count = 0.', 'Loop over text one character at a time.', 'Compare character == target. Increment the counter only on a match.', 'Return count after the loop; keep the input/output wrapper.'],
    solution: 'def count_character(text, target):\n    count = 0\n    for character in text:\n        if character == target:\n            count += 1\n    return count',
    checks: ['Sample: banana and a → Count: 3.', 'What changes if the target is uppercase A?', 'Why initialize count before the loop?']
  },
  '7ef917a6-c975-487f-8567-e87d08504956': {
    minutes: '14:44–14:50 · 6 min',
    summary: 'Find how many complete weekly deposits are needed to reach or exceed the goal.',
    steps: ['Predict the answer for goal 100 and weekly deposit 30.', 'Start savings and weeks at zero.', 'While savings is below goal, add one weekly deposit and increment weeks.', 'Return weeks after the loop. Keep the provided input/output wrapper.'],
    solution: 'def weeks_to_goal(goal, weekly):\n    savings = 0\n    weeks = 0\n    while savings < goal:\n        savings += weekly\n        weeks += 1\n    return weeks',
    checks: ['Trace savings 0 → 30 → 60 → 90 → 120. Expected Weeks: 4.', 'Why use < rather than <=?', 'What happens if goal is zero? The task guarantees weekly is positive.']
  }
}

export function ActivityPreview({ activity }: { activity: Activity }) {
  const [open, setOpen] = useState(false)
  const [starter, setStarter] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const correction = corrections[activity.id]
  useEffect(() => {
    if (!open || activity.activity_type !== 'coding') return
    let active = true
    setLoading(true)
    setError('')
    void (async () => {
      try {
        const { data, error: cause } = await supabase.from('cs_coding_challenges')
          .select('starter_code').eq('activity_id', activity.id).maybeSingle()
        if (cause) throw cause
        if (active) setStarter(data?.starter_code ?? '')
      } catch {
        if (active) setError('Starter code unavailable. You can still read the exercise.')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [open, activity.id, activity.activity_type, retry])
  return <details className="activity-preview" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Preview exercise{correction ? ' · Guided correction available' : ''}</summary>
    {open && <div className="activity-preview-body">
      <h4>Student-facing instructions</h4>
      <LearningInstructions text={activity.instructions}/>
      {activity.activity_type === 'coding' && <>
        <h4>Starter code</h4>
        {loading ? <p role="status">Loading starter code…</p> : error ? <p role="alert">{error} <button className="button secondary compact" onClick={() => setRetry(value => value + 1)}>Retry</button></p> : <pre className="review-code">{starter || '# No starter code provided'}</pre>}
      </>}
      {correction && <details className="activity-correction">
        <summary>Teacher correction · {correction.minutes}</summary>
        <p>{correction.summary}</p>
        <ol>{correction.steps.map(step => <li key={step}>{step}</li>)}</ol>
        <details><summary>Reveal worked function</summary><pre className="review-code">{correction.solution}</pre></details>
        <h4>Check understanding</h4>
        <ul>{correction.checks.map(check => <li key={check}>{check}</li>)}</ul>
        <p className="caption">Worked example for classroom correction. No hidden tests or student submissions are displayed here.</p>
      </details>}
    </div>}
  </details>
}
