import { useEffect, useState } from 'react'
import { defaultSort, isSortSnapshot, selectionTrace, bubbleTrace, type SortSnapshot } from '../utils/selectionTrace'
import './selection-sort.css'

export function SelectionSortSimulation({ snapshot, onChange, readOnly = false, algorithm = 'selection' }: {
  snapshot?: SortSnapshot; onChange: (next: SortSnapshot) => void; readOnly?: boolean; algorithm?: 'selection' | 'bubble'
}) {
  const bubble = algorithm === 'bubble'
  const label = bubble ? 'Bubble Sort' : 'Selection Sort'
  const state = isSortSnapshot(snapshot) && (snapshot.algorithm === 'bubble') === bubble ? snapshot : {...defaultSort(), ...(bubble ? {algorithm:'bubble' as const} : {})}
  const frames = bubble ? bubbleTrace(state.values) : selectionTrace(state.values)
  const snapshotFor = (values: number[], step: number): SortSnapshot => ({values,step,...(bubble?{algorithm:'bubble' as const}:{})})
  const step = state.step
  const frame = frames[step]!
  const [playing, setPlaying] = useState(false)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const done = step === frames.length - 1
  useEffect(() => {
    if (!playing || readOnly || done) return
    const timer = window.setTimeout(() => onChange({...state, step: step + 1}), 850)
    return () => window.clearTimeout(timer)
  }, [playing, readOnly, done, step, state, onChange])
  const seek = (next: number) => {
    setPlaying(false)
    if (!readOnly) onChange(snapshotFor(state.values, Math.max(0, Math.min(frames.length - 1, next))))
  }
  const load = (values: number[]) => {
    if (readOnly) return
    setPlaying(false); setError(''); setDraft(''); onChange(snapshotFor(values, 0))
  }
  const apply = () => {
    const parts = draft.trim().split(/[\s,]+/)
    if (!draft.trim() || parts.some(p => !/^-?\d+$/.test(p))) {
      setError('Enter integers separated by spaces or commas.'); return
    }
    const next = snapshotFor(parts.map(Number), 0)
    if (!isSortSnapshot(next)) { setError('Enter 1–8 integers from -99 to 999.'); return }
    load(next.values)
  }
  const max = Math.max(1, ...frame.values.map(Math.abs))
  const nextPass = frames.findIndex((f, index) => index > step && (f.phase === 'pass' || f.phase === 'done'))
  return <section className="sort-sim" aria-label={"Interactive "+label}>
    <div className="sort-sim-head"><strong>Interactive lab · {label}</strong><span>Step {step} / {frames.length - 1}</span></div>
    <p className="sort-sim-note">{bubble?'Predict whether the adjacent pair needs a swap. Green positions are finalized on the right.':'Predict the next minimum or swap before advancing. Green positions are finalized.'}</p>
    {!readOnly && <div className="sort-sim-controls">
      <label>Try your own list <input aria-label="Custom integers" placeholder={state.values.join(', ')} value={draft} maxLength={80} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();apply()}}}/></label>
      <button type="button" className="button compact secondary" onClick={apply}>Load</button>
      <button type="button" className="button compact secondary" onClick={()=>load(defaultSort().values)}>Example</button>
      <button type="button" className="button compact secondary" onClick={()=>load([4,-2,4,0,7])}>Duplicates & negatives</button>
      <button type="button" className="button compact secondary" onClick={()=>load(Array.from({length:5},()=>Math.floor(Math.random()*90)+10))}>Random</button>
    </div>}
    {error && <p role="alert">{error}</p>}
    <div className="sort-sim-bars" role="list" aria-label="Current list">
      {frame.values.map((v,index)=>{
        const fixed=bubble?index>=frame.values.length-frame.finalized:index<frame.finalized
        const minimum=!fixed && index===frame.min
        const current=!fixed && (index===frame.j || (bubble && frame.j!==null && index===frame.j+1))
        const tag=[fixed?'Finalized':'',minimum?'min_index':'',current?(bubble&&index!==frame.j?'j+1':'j'):'',!bubble&&!fixed&&index===frame.i?'i':''].filter(Boolean).join(' · ')
        return <div className={'sort-sim-item'+(fixed?' fixed':minimum?' minimum':current?' current':'')} role="listitem" key={index} aria-label={'Index '+index+', value '+v+(tag?', '+tag:'')}>
          <div className="sort-sim-bar-zone"><div className={'sort-sim-bar'+(v<0?' negative':'')} style={{height:Math.max(8,Math.abs(v)/max*100)+'%'}}><span>{v}</span></div></div>
          <span className="sort-sim-index">{index}</span><span className="sort-sim-tag">{tag||'\u00a0'}</span>
        </div>
      })}
    </div>
    <p className="sort-sim-note">Bar height represents absolute magnitude; negative values are labeled.</p>
    <div className="sort-sim-metrics"><span>i: {frame.phase==='done'?'—':frame.i}</span><span>j: {frame.j??'—'}</span>{bubble?<span>j+1: {frame.j===null?'—':frame.j+1}</span>:<span>min_index: {frame.min??'—'}</span>}<span>Comparisons: {frame.comparisons}</span><span>Swaps: {frame.swaps}</span></div>
    <p className="sort-sim-message" role="status" aria-live="polite">{frame.message}</p>
    <input type="range" aria-label={label+" trace step"} min={0} max={frames.length-1} value={step} disabled={readOnly} onChange={e=>seek(Number(e.target.value))}/>
    {!readOnly && <div className="guided-actions">
      <button type="button" className="button compact secondary" onClick={()=>seek(0)} disabled={!step&&!playing}>Reset</button>
      <button type="button" className="button compact secondary" onClick={()=>seek(step-1)} disabled={!step}>Previous</button>
      <button type="button" className="button compact" onClick={()=>seek(step+1)} disabled={done}>Next step</button>
      <button type="button" className="button compact secondary" onClick={()=>seek(nextPass)} disabled={done||nextPass<0}>Next pass</button>
      <button type="button" className="button compact secondary" onClick={()=>{if(done){seek(0);setPlaying(true)}else setPlaying(!playing)}}>{playing&&!done?'Pause':'Play'}</button>
    </div>}
    <p className="sort-sim-note">{label} makes n(n − 1) / 2 comparisons in this basic implementation. This lab is ungraded and runs without Python or an external service.</p>
  </section>
}
