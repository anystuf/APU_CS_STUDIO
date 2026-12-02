import { useEffect, useState } from 'react'
import CodeMirror from '@uiw/react-codemirror'
import { python } from '@codemirror/lang-python'
import { Check, ChevronLeft, ChevronRight, Play, RotateCcw, Square } from 'lucide-react'
import { runPython, stopPython } from '../lib/pyodide/runner'
import './guided-lesson.css'
import type { TeachingCue, SectionScript, LessonScript } from '../utils/teacherScripts'

type GuidedCheck = { question: string; options: string[]; answer: number; feedback: string }
type GuidedDemo = { code: string; output: string; explanation: string; visual?: { label: string; items: string[] }[] }

function ConceptCheck({ data }: { data: GuidedCheck }) {
  const [selected, setSelected] = useState<number | null>(null)
  return <div className="guided-check"><h3>Check your understanding</h3><p>{data.question}</p><div className="guided-options" role="group" aria-label={data.question}>{data.options.map((option, i) => <button type="button" key={i} aria-pressed={selected === i} className={selected === i ? (i === data.answer ? 'guided-correct' : 'guided-retry') : ''} onClick={() => setSelected(i)}>{option}</button>)}</div>{selected !== null && <p role="status" className={`guided-feedback ${selected === data.answer ? "guided-feedback-correct" : "guided-feedback-retry"}`}>{selected === data.answer ? 'Correct! ' + data.feedback : 'Not quite. Revisit the example and try again.'}</p>}</div>
}
function GuidedRun({ data, teacher = false, draft, onDraftChange }: { data: GuidedDemo; teacher?: boolean; draft?: string; onDraftChange?: (code:string)=>void }) {
  const [localCode, setLocalCode] = useState(teacher ? '' : data.code)
  const code = teacher && draft !== undefined ? draft : localCode
  const setCode = (value:string) => { setLocalCode(value); onDraftChange?.(value) }
  const [result, setResult] = useState('')
  const [running, setRunning] = useState(false)
  const [revealed, setRevealed] = useState(false)
  const [showExample, setShowExample] = useState(false)
  useEffect(() => () => stopPython(), [])
  async function run() {
    setRunning(true); setResult('')
    try { const r = await runPython(code, ''); setResult(r.stderr || r.stdout || '(No output)') }
    catch (error) { setResult(error instanceof Error ? error.message : 'Unable to run Python. Try again.') }
    finally { setRunning(false) }
  }
  function reset() {
    if (teacher && code.trim() && !window.confirm('Clear your live code?')) return
    setCode(teacher ? '' : data.code); setResult(''); setRevealed(false); setShowExample(false)
  }
  return <div className="guided-demo">
    {teacher && <p className="guided-live-hint">Live coding</p>}
    <div className="guided-editor"><div className="guided-editor-bar"><span>Python</span><span>{teacher ? 'live.py' : 'example.py'}</span></div>
    <CodeMirror aria-label={teacher?'Teacher live coding editor':'Editable Python example'} value={code} onChange={setCode} extensions={[python()]} theme="dark" minHeight={teacher?'180px':'128px'} readOnly={running} basicSetup={{lineNumbers:true,foldGutter:false}}/></div>
    <div className="guided-actions">
      <button type="button" className="button compact" disabled={running || (teacher && !code.trim())} onClick={() => void run()}><Play size={15} aria-hidden="true"/> {running ? 'Running…' : 'Run code'}</button>
      {running && <button type="button" className="button compact secondary" onClick={stopPython}><Square size={15} aria-hidden="true"/> Stop</button>}
      <button type="button" className="button compact secondary" disabled={running} onClick={reset}><RotateCcw size={15} aria-hidden="true"/> {teacher?'Clear editor':'Reset'}</button>
      {teacher && <button type="button" className="button compact secondary" aria-expanded={showExample} onClick={()=>setShowExample(v=>!v)}>{showExample?'Hide example':'Show example'}</button>}
      {(data.explanation || data.output || data.visual?.length) && <button type="button" className="button compact secondary" aria-expanded={revealed} onClick={() => setRevealed(v => !v)}>{revealed ? 'Hide explanation' : 'Show explanation'}</button>}
    </div>
    {result && <div aria-live="polite"><h4>Output</h4><pre>{result}</pre></div>}
    {teacher && showExample && <section className="guided-reference"><h4>Reference example</h4><pre>{data.code}</pre><button type="button" className="button compact secondary" disabled={running} onClick={()=>{if(code.trim()&&!window.confirm('Replace your live code with the reference example?'))return;setCode(data.code);setResult('')}}>Load into editor</button></section>}
    {revealed && <div>{data.output && <><h4>Expected output (original example)</h4><pre>{data.output}</pre></>}{Array.isArray(data.visual) && data.visual.map((row, i) => <div key={i} style={{margin: '.75rem 0'}}><p><strong>{row.label}</strong></p><div style={{display:'flex',flexWrap:'wrap',gap:'.35rem'}}>{row.items.map((item, j) => <span key={j} style={{border:'1px solid #9aaea4',borderRadius:'.45rem',padding:'.5rem',fontFamily:'monospace'}}>{item}</span>)}</div></div>)}<p>{data.explanation}</p></div>}
  </div>
}
function TeacherCue({ cue, title }: { cue?: TeachingCue; title: string }) {
  if (!cue) return null
  const groups = [['SAY',cue.say],['ASK',cue.ask],['TYPE',cue.type],['DRAW',cue.draw],['EXPECTED',cue.expected]] as const
  return <aside className="teacher-cue" aria-label="Teaching script"><p className="teacher-cue-title">{title}</p>{groups.map(([label,lines])=>lines?.length ? <div className="teacher-cue-group" key={label}><strong>{label}</strong><div>{lines.map((line,i)=><p key={i}>{line}</p>)}</div></div>:null)}</aside>
}
function TeacherNotes({ script, title }: { script:SectionScript; title:string }) {
  return <aside className="teacher-notes-panel" aria-label="Teacher reference"><details open><summary>Teacher notes · {title}</summary><div className="teacher-notes-body"><TeacherCue cue={script.intro} title="Opening"/>{script.demos?.map((cue,i)=><TeacherCue key={i} cue={cue} title={`Example ${i+1}`}/>)}<TeacherCue cue={script.closing} title="Closing"/></div></details></aside>
}
function GuidedSectionBody({ markdown, teacher = false, sectionIndex, drafts, onDraftChange }: { markdown: string; teacher?:boolean; sectionIndex:number; drafts:Record<string,string>; onDraftChange:(key:string,code:string)=>void }) {
  const parts = markdown.split(teacher ? /(```(?:check|demo|python|py)\n[\s\S]*?\n```)/g : /(```(?:check|demo)\n[\s\S]*?\n```)/g)
  return <>{parts.map((part, i) => {
    const match = part.match(/^```(check|demo|python|py)\n([\s\S]*?)\n```$/)
    const key = sectionIndex + ':' + i
    if (teacher && match && (match[1] === 'python' || match[1] === 'py')) return <GuidedRun key={i} data={{code:match[2]!,output:'',explanation:''}} teacher draft={drafts[key]??''} onDraftChange={code=>onDraftChange(key,code)}/>
    if (match) {
      try {
        const data = JSON.parse(match[2]!)
        if (match[1] === 'check' && typeof data.question === 'string' && Array.isArray(data.options) && data.options.every((v: unknown) => typeof v === 'string') && Number.isInteger(data.answer) && data.answer >= 0 && data.answer < data.options.length && typeof data.feedback === 'string') return <ConceptCheck key={i} data={data as GuidedCheck}/>
        if (match[1] === 'demo' && typeof data.code === 'string' && typeof data.output === 'string' && typeof data.explanation === 'string') {
          return <GuidedRun key={i} data={data as GuidedDemo} teacher={teacher} draft={teacher ? drafts[key]??'' : undefined} onDraftChange={teacher ? code=>onDraftChange(key,code) : undefined}/>
        }
      } catch { /* malformed content remains visible as Markdown */ }
    }
    return <Markdown key={i} components={lessonImages} allowedElements={bodyElements} unwrapDisallowed>{part.replace(/\u2014/g, '-')}</Markdown>
  })}</>
}
export function GuidedLesson({ text, teacher = false, script }: { text: string; teacher?: boolean; script?:LessonScript }) {
  const sections = guidedSections(text)
  const [active, setActive] = useState(0)
  const [complete, setComplete] = useState<number[]>([])
  const [drafts,setDrafts] = useState<Record<string,string>>({})
  const current = sections[active]
  if (!current) return <LearningInstructions text={text} teacher={teacher}/>
  const next = () => { setComplete(old => old.includes(active) ? old : [...old, active]); if (active < sections.length - 1) setActive(active + 1) }
  const cleanTitle = (title: string) => title.replace(/^\d+\.\s*/, '').split(' · ')[0]!
  const duration = (title: string) => title.split(' · ')[1]
  const currentScript=teacher?script?.[cleanTitle(current.title)]:undefined
  return <section className="guided-lesson" aria-label="Guided lesson">
    <div className="guided-header"><strong>Lesson content</strong><span>{complete.length}/{sections.length} sections reviewed</span></div>
    <progress value={complete.length} max={sections.length} aria-label="Sections reviewed"/>
    <div className={`guided-layout${currentScript ? " has-teacher-notes" : ""}`}>
      <nav className="guided-nav" aria-label="Lesson sections">{sections.map((section, i) => <button type="button" key={i} aria-current={i === active ? 'step' : undefined} onClick={() => setActive(i)}><span className="guided-step-number">{complete.includes(i) ? <Check size={15} aria-label="Reviewed"/> : i + 1}</span><span className="guided-step-name">{cleanTitle(section.title)}{duration(section.title) && <small>{duration(section.title)}</small>}</span></button>)}</nav>
      <div className="guided-main"><section key={active} className="guided-content"><div className="guided-section-meta">Section {active+1} of {sections.length}{duration(current.title) ? ' · '+duration(current.title) : ''}</div><h2>{cleanTitle(current.title)}</h2><GuidedSectionBody markdown={current.markdown} teacher={teacher} sectionIndex={active} drafts={drafts} onDraftChange={(key,code)=>setDrafts(old=>({...old,[key]:code}))}/></section>
      <div className="guided-actions guided-pagination"><button type="button" className="button compact secondary" disabled={active === 0} onClick={() => setActive(active - 1)}><ChevronLeft size={16} aria-hidden="true"/> Previous</button><button type="button" className="button compact" onClick={next}>{active === sections.length - 1 ? (complete.includes(active) ? 'Reviewed' : 'Mark as reviewed') : 'Continue'}{active < sections.length - 1 && <ChevronRight size={16} aria-hidden="true"/>}</button></div></div>
      {currentScript&&<TeacherNotes key={active} script={currentScript} title={cleanTitle(current.title)}/>}
    </div><p className="work-meta">{teacher ? 'Live code stays available as you move between lesson sections during this session. It is not submitted to the class.' : 'Reading progress is tracked for this session. Submit your coding activity to save your work.'}</p></section>
}

import Markdown, { type Components } from 'react-markdown'
import { guidedSections, instructionBody, instructionSections, instructionTime } from '../utils/learningContent'

const titleComponents: Components = { p: ({ children }) => <h2>{children}</h2> }
const titleElements = ['p', 'strong', 'em', 'code']
const lessonImages: Components = { img: ({ src, alt }) => typeof src === "string" && /^lesson-assets\/[a-z0-9-]+\.(svg|png|webp|jpe?g)$/.test(src) ? <img className="lesson-illustration" src={`${import.meta.env.BASE_URL}${src}`} alt={alt ?? ""} loading="lazy" decoding="async"/> : <span>{alt}</span> }
const bodyElements = ['img', 'p', 'strong', 'em', 'code', 'pre', 'ol', 'ul', 'li', 'a', 'blockquote', 'hr', 'h2', 'h3', 'h4', 'br']

export function LearningInstructions({ text, teacher = false }: { text: string; teacher?:boolean }) {
  const components:Components = teacher ? {...lessonImages, pre:({children})=><details className="guided-reference"><summary>Show code example</summary><pre>{children}</pre></details>} : lessonImages
  const time = instructionTime(text)
  const separatorHelp = /registrations?/i.test(text) && /split\(\s*['"]\|['"]\s*\)|separated by (?:the )?`?\|/i.test(text)
  return <div className="learning-instructions">{time && <p className="filter-summary">Estimated time: {time}</p>}{separatorHelp && <p className="separator-help">The vertical bar <code>|</code> separates registrations. For example, <code>Billy|Kent</code> contains two registrations.</p>}{instructionSections(instructionBody(text)).map((section, index) => <section key={index} className="instruction-section"><Markdown components={titleComponents} allowedElements={titleElements} unwrapDisallowed>{section.title.replace(/\s+\|\s+/g, ' · ').replace(/\u2014/g, '-')}</Markdown><Markdown components={components} allowedElements={bodyElements} unwrapDisallowed>{section.markdown.replace(/\u2014/g, '-')}</Markdown></section>)}</div>
}
