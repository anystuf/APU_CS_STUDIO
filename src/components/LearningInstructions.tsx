import { useEffect, useRef, useState, type ReactNode, type SetStateAction } from 'react'
import { TeachingInk } from './TeachingInk'
import { SelectionSortSimulation } from './SelectionSortSimulation'
import CodeMirror from '@uiw/react-codemirror'
import { python } from '@codemirror/lang-python'
import { BookOpen, Check, ChevronLeft, ChevronRight, Code2, Lightbulb, PenLine, Play, Presentation, RotateCcw, Square } from 'lucide-react'
import { runPython, stopPython } from '../lib/pyodide/runner'
import './guided-lesson.css'
import {emptyExample,emptyPresenter,navigateSection,patchExample,type ExampleState,type PresenterControl} from '../utils/presenterState'
import type { TeachingCue, SectionScript, LessonScript } from '../utils/teacherScripts'

import { attemptsFor,conceptSummary,lessonChecks,lessonComplete,type GuidedCheck } from '../utils/conceptProgress'
import { useConceptAttempts } from '../features/concepts/useConceptAttempts'
type ConceptControl=ReturnType<typeof useConceptAttempts>
export type LearningMode = 'learn' | 'practice' | 'teach'
type GuidedDemo = { code: string; output: string; explanation: string; visual?: { label: string; items: string[] }[] }

function ConceptCheck({ data, selection, onSelect, readOnly=false, concepts }: { data: GuidedCheck;selection?:number|null;onSelect?:(value:number)=>void;readOnly?:boolean;concepts?:ConceptControl }) {
 const [localSelected,setLocalSelected]=useState<number|null>(null)
 const [saving,setSaving]=useState(false)
 const [saveError,setSaveError]=useState('')
 const history=concepts?attemptsFor(concepts.rows,data):[]
 const passed=history.find(r=>r.correct)
 const last=history[history.length-1]
 const selected=concepts?(passed??last)?.choice??null:onSelect?selection??null:localSelected
 const setSelected=async(value:number)=>{
  if(readOnly||saving||passed)return
  if(concepts){setSaving(true);setSaveError('');try{await concepts.submit(data,value)}catch{setSaveError('Answer not saved. Please try again.')}finally{setSaving(false)}}
  else if(onSelect)onSelect(value);else setLocalSelected(value)
 }
 return <div className="guided-check"><h3>Check Your Understanding</h3><p>{data.question}</p>{concepts&&<p className="work-meta">{saving?'Saving answer…':passed?'Completed · '+history.length+' attempt(s)':history.length?history.length+' attempt(s) · Try again':'Answer independently.'}</p>}<div className="guided-options" role="group" aria-label={data.question}>{data.options.map((option,i)=><button type="button" key={i} disabled={readOnly||saving||Boolean(passed)||Boolean(concepts?.loading)||Boolean(concepts?.error)} aria-pressed={selected===i} className={selected===i?(i===data.answer?'guided-correct':'guided-retry'):''} onClick={()=>void setSelected(i)}>{option}</button>)}</div>{saveError&&<p role="alert">{saveError}</p>}{selected!==null&&<p role="status" className={`guided-feedback ${selected===data.answer?'guided-feedback-correct':'guided-feedback-retry'}`}>{selected===data.answer?'Correct! '+data.feedback:'Not quite. Revisit the example and try again.'}</p>}</div>
}
function GuidedRun({ data, teacher = false, mode = 'learn', live, onLiveChange, readOnly=false }: { data: GuidedDemo;teacher?:boolean;mode:LearningMode;live?:ExampleState;onLiveChange?:(patch:SetStateAction<Partial<ExampleState>>)=>void;readOnly?:boolean }) {
  const [local,setLocal]=useState(()=>emptyExample(''))
  const [editorHeight, setEditorHeight] = useState(teacher ? 240 : 180)
  const [annotationsOpen,setAnnotationsOpen]=useState(teacher)
  useEffect(()=>setAnnotationsOpen(teacher),[teacher])
  const resizeStart = useRef<{ y: number; height: number } | null>(null)
  const resizeEditor = (height: number) => setEditorHeight(Math.max(120, Math.min(720, height)))
  const {code,result,running,revealed,showExample}=live??local
  const patch=(change:Partial<ExampleState>)=>{if(readOnly)return;if(onLiveChange)onLiveChange(change);else setLocal(old=>({...old,...change}))}
  const setCode=(value:string)=>{if(value!==code)patch({code:value})}
  useEffect(()=>()=>{if(!readOnly)stopPython()},[readOnly])
  async function run(){
    if(readOnly||running)return
    patch({running:true,result:''})
    try{const result=await runPython(code,'');patch({result:result.stderr||result.stdout||'(No output)',running:false})}
    catch(error){patch({result:error instanceof Error?error.message:'Unable to run Python. Try again.',running:false})}
  }
  function reset(){
    if(readOnly)return
    if(teacher&&code.trim()&&!window.confirm('Clear your live code?'))return
    patch(emptyExample(''))
  }
  return <div className="guided-demo">
    {!teacher&&mode==='learn'&&<p className="work-meta"><strong>Follow Along:</strong> Run the example, notice the output, and connect it to the explanation. These examples are practice, not graded work.</p>}
    {!teacher&&mode==='practice'&&<p className="work-meta guided-practice-prompt"><strong>Practice challenge:</strong> Predict the result, change one value, run your code, and explain what changed before revealing the reference.</p>}
    <div className="guided-editor"><div className="guided-editor-bar"><span>Python</span><span>{teacher ? 'live.py' : 'example.py'}</span></div>
    <TeachingInk readOnly={readOnly} toolsVisible={annotationsOpen} ink={(live??local).ink} onInkChange={action => {
      const update = (previous:Partial<ExampleState>) => ({ink: typeof action === 'function' ? action(previous.ink ?? []) : action})
      if(onLiveChange)onLiveChange(update)
      else setLocal(previous=>({...previous,...update(previous)}))
    }}><CodeMirror aria-label={teacher?'Teacher live coding editor':'Editable Python example'} value={code} onChange={setCode} extensions={[python()]} theme="dark" height={editorHeight+'px'} readOnly={readOnly||running} basicSetup={{lineNumbers:true,foldGutter:false}}/></TeachingInk>
    {!readOnly && <div className="guided-editor-resize" role="separator" aria-label="Resize Python editor" aria-orientation="horizontal" aria-valuemin={120} aria-valuemax={720} aria-valuenow={editorHeight} tabIndex={0}
      onPointerDown={event=>{
        if(event.button!==0)return
        resizeStart.current={y:event.clientY,height:editorHeight}
        event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerMove={event=>{
        const start=resizeStart.current
        if(start&&event.currentTarget.hasPointerCapture(event.pointerId))resizeEditor(start.height+event.clientY-start.y)
      }}
      onLostPointerCapture={()=>{resizeStart.current=null}}
      onKeyDown={event=>{
        if(event.key!=='ArrowUp'&&event.key!=='ArrowDown')return
        event.preventDefault()
        resizeEditor(editorHeight+(event.key==='ArrowDown'?20:-20))
      }}
    />}
    </div>
    <div className="guided-actions">
      {!readOnly&&<button type="button" className="button compact secondary guided-annotation-toggle" aria-expanded={annotationsOpen} onClick={()=>setAnnotationsOpen(open=>!open)}><PenLine size={15} aria-hidden="true"/> {annotationsOpen?'Hide annotations':'Annotate'}</button>}
      <button type="button" className="button compact" disabled={readOnly||running || !code.trim()} onClick={() => void run()}><Play size={15} aria-hidden="true"/> {running ? 'Running…' : 'Run code'}</button>
      {running && <button type="button" className="button compact secondary" disabled={readOnly} onClick={stopPython}><Square size={15} aria-hidden="true"/> Stop</button>}
      <button type="button" className="button compact secondary" disabled={readOnly||running} onClick={reset}><RotateCcw size={15} aria-hidden="true"/> Clear editor</button>
      {<button type="button" className="button compact secondary" disabled={readOnly} aria-expanded={showExample} onClick={()=>patch({showExample:!showExample})}>{showExample?'Hide reference':mode==='practice'?'Reveal reference':'Show example'}</button>}
      {(data.explanation || data.output || data.visual?.length) && <button type="button" className="button compact secondary" disabled={readOnly} aria-expanded={revealed} onClick={() => patch({revealed:!revealed})}>{revealed ? 'Hide explanation' : mode==='practice'?'Reveal explanation':'Show explanation'}</button>}
    </div>
    {result && <div aria-live="polite"><h4>Output</h4><pre>{result}</pre></div>}
    {showExample && <section className="guided-reference"><h4>Reference example</h4><pre>{data.code}</pre><button type="button" className="button compact secondary" disabled={readOnly||running} onClick={()=>{if(code.trim()&&!window.confirm('Replace your code with the reference example?'))return;patch({code:data.code,result:''})}}>{teacher?'Load into editor':'Copy example to editor'}</button></section>}
    {revealed && <div>{data.output && <><h4>Expected output (original example)</h4><pre>{data.output}</pre></>}{Array.isArray(data.visual) && data.visual.map((row, i) => <div key={i} style={{margin: '.75rem 0'}}><p><strong>{row.label}</strong></p><div style={{display:'flex',flexWrap:'wrap',gap:'.35rem'}}>{row.items.map((item, j) => <span key={j} style={{border:'1px solid #9aaea4',borderRadius:'.45rem',padding:'.5rem',fontFamily:'monospace'}}>{item}</span>)}</div></div>)}<p>{data.explanation}</p></div>}
  </div>
}
function TeacherCue({ cue, title }: { cue?: TeachingCue; title: string }) {
  if (!cue) return null
  const groups = [['SAY',cue.say],['ASK',cue.ask],['TYPE',cue.type],['FOLLOW ALONG',cue.followAlong??(title.startsWith('Example ')&&cue.type?.length?['Students type the same example in their own editor and click Run code.']:undefined)],['DRAW',cue.draw],['EXPECTED',cue.expected]] as const
  return <aside className="teacher-cue" aria-label="Teaching script"><p className="teacher-cue-title">{title}</p>{groups.map(([label,lines])=>lines?.length ? <div className="teacher-cue-group" key={label}><strong>{label}</strong><div>{lines.map((line,i)=><p key={i}>{line}</p>)}</div></div>:null)}</aside>
}
function TeacherNotes({ script, title }: { script:SectionScript; title:string }) {
  return <aside className="teacher-notes-panel" aria-label="Teacher reference"><details open><summary>Teacher notes · {title}</summary><div className="teacher-notes-body"><TeacherCue cue={script.intro} title="Opening"/>{script.demos?.map((cue,i)=><TeacherCue key={i} cue={cue} title={`Example ${i+1}`}/>)}<TeacherCue cue={script.closing} title="Closing"/></div></details></aside>
}
function GuidedSectionBody({ markdown, teacher = false, mode, sectionIndex, control, concepts }: { markdown: string; teacher?:boolean; mode:LearningMode; sectionIndex:number; control:PresenterControl;concepts?:ConceptControl }) {
  const teaching=teacher&&mode==='teach'
  const parts = markdown.split(teaching ? /(```(?:check|demo|python|py)\n[\s\S]*?\n```)/g : /(```(?:check|demo)\n[\s\S]*?\n```)/g)
  return <>{parts.map((part, i) => {
    const match = part.match(/^```(check|demo|python|py)\n([\s\S]*?)\n```$/)
    const key = sectionIndex + ':' + i
    const wrap=(child:ReactNode)=><div key={i} data-present-block={key}>{child}</div>
    const demo=(data:GuidedDemo)=>wrap(<GuidedRun data={data} teacher={teaching} mode={mode} readOnly={control.readOnly} live={teaching?(control.state.examples[key]??emptyExample()):undefined} onLiveChange={teaching?patch=>control.setState(old=>patchExample(old,key,typeof patch==='function'?patch(old.examples[key]??emptyExample()):patch)):undefined}/>)
    if (teaching && match && (match[1] === 'python' || match[1] === 'py')) return demo({code:match[2]!,output:'',explanation:''})
    if (match) {
      try {
        const data = JSON.parse(match[2]!)
        if (match[1] === 'check' && typeof data.question === 'string' && Array.isArray(data.options) && data.options.every((v: unknown) => typeof v === 'string') && Number.isInteger(data.answer) && data.answer >= 0 && data.answer < data.options.length && typeof data.feedback === 'string') return wrap(<ConceptCheck data={data as GuidedCheck} concepts={teaching?undefined:concepts} readOnly={control.readOnly} selection={teaching?control.state.checks[key]??null:undefined} onSelect={teaching?value=>control.setState(old=>({...old,checks:{...old.checks,[key]:value}})):undefined}/>)
        if (match[1] === 'demo' && typeof data.code === 'string' && typeof data.output === 'string' && typeof data.explanation === 'string') {
          return demo(data as GuidedDemo)
        }
      } catch { /* malformed content remains visible as Markdown */ }
    }
    const hasSortFigure = /!\[[^\]]*\]\(lesson-assets\/sort-selection-passes\.svg\)/.test(part)
    const hasBubbleFigure = /!\[[^\]]*\]\(lesson-assets\/sort-bubble-passes\.svg\)/.test(part)
    const bubbleKey=sectionIndex+':'+(i+10000)
    const prose=<Markdown components={lessonImages} allowedElements={bodyElements} unwrapDisallowed>{part.replace(/\u2014/g, '-')}</Markdown>
    return wrap(<>{mode==='practice'&&part.trim()?<details className="guided-practice-notes"><summary><BookOpen size={15} aria-hidden="true"/> Review concept notes</summary>{prose}</details>:prose}{hasSortFigure&&<SelectionSortSimulation snapshot={control.state.sorts?.[key]} readOnly={control.readOnly} onChange={next=>{if(!control.readOnly)control.setState(old=>({...old,sorts:{...old.sorts,[key]:next}}))}}/>}{hasBubbleFigure&&<SelectionSortSimulation algorithm="bubble" snapshot={control.state.sorts?.[bubbleKey]} readOnly={control.readOnly} onChange={next=>{if(!control.readOnly)control.setState(old=>({...old,sorts:{...old.sorts,[bubbleKey]:next}}))}}/>}</>)
  })}</>
}
export function GuidedLesson({ text, teacher = false, script, presentation, lessonId, studentId, coding, initialMode, modeLocked = false }: { text: string; teacher?: boolean; script?:LessonScript;presentation?:PresenterControl;lessonId?:string;studentId?:string;coding?:{required:number;passed:number};initialMode?:LearningMode;modeLocked?:boolean }) {
  const sections = guidedSections(text)
  const saved=useConceptAttempts(!teacher&&studentId?lessonId:undefined,studentId)
  const tracked=!teacher&&Boolean(lessonId&&studentId)
  const checks=lessonChecks(text)
  const summary=conceptSummary(checks,saved.rows)
  const sectionPassed=(index:number)=>{const s=conceptSummary(checks.filter(x=>x.section===index),saved.rows);return s.required>0&&s.passed===s.required}
  const firstPending=checks.find(x=>x.required&&!attemptsFor(saved.rows,x.data).some(r=>r.correct))
  const [mode,setMode]=useState<LearningMode>(()=>modeLocked?'teach':initialMode??(teacher?'teach':'learn'))
  useEffect(()=>{if(modeLocked)setMode('teach')},[modeLocked])
  const [local,setLocal]=useState(emptyPresenter)
  const control:PresenterControl=presentation??{state:local,setState:setLocal,readOnly:false,enabled:false}
  const {state,setState,readOnly,enabled,syncTabs}=control
  const active=Math.min(Math.max(0,state.active),Math.max(0,sections.length-1)),complete=state.complete
  const current=sections[active],main=useRef<HTMLDivElement>(null)
  const teaching=teacher&&mode==='teach'
  const activeRef=useRef(active)
  useEffect(()=>{activeRef.current=active},[active])
  useEffect(()=>{
    if(!enabled||readOnly)return
    let frame=0
    const capture=()=>{
      if(frame||(syncTabs&&!document.hasFocus()))return
      frame=requestAnimationFrame(()=>{
        frame=0;const root=main.current?.querySelector('.guided-content');if(!root)return
        const target=window.innerHeight*.2,blocks=Array.from(root.querySelectorAll<HTMLElement>('[data-present-block]'))
        const found=blocks.find(el=>el.getBoundingClientRect().bottom>target),rect=(found??root).getBoundingClientRect()
        const block=found?.dataset.presentBlock??'section',fraction=Math.round(Math.max(0,Math.min(1,(target-rect.top)/Math.max(1,rect.height)))*100)/100
        setState(old=>old.active!==activeRef.current||(old.scroll.block===block&&old.scroll.fraction===fraction)?old:{...old,scroll:{block,fraction}})
      })
    }
    window.addEventListener('scroll',capture,{passive:true});capture()
    return()=>{window.removeEventListener('scroll',capture);cancelAnimationFrame(frame)}
  },[enabled,readOnly,setState,syncTabs])
  useEffect(()=>{
    if(!enabled||(!readOnly&&(!syncTabs||document.hasFocus())))return
    const frame=requestAnimationFrame(()=>{
      const root=main.current?.querySelector('.guided-content');if(!root)return
      const anchor=Array.from(root.querySelectorAll<HTMLElement>('[data-present-block]')).find(el=>el.dataset.presentBlock===state.scroll.block)??root
      const rect=anchor.getBoundingClientRect()
      window.scrollTo({top:Math.max(0,window.scrollY+rect.top+rect.height*state.scroll.fraction-window.innerHeight*.2),behavior:'auto'})
    })
    return()=>cancelAnimationFrame(frame)
  },[readOnly,enabled,syncTabs,active,state.scroll.block,state.scroll.fraction])
  const navigate=(index:number,review=false)=>{
    if(readOnly)return
    setState(old=>navigateSection(old,index,review))
    if(enabled)requestAnimationFrame(()=>main.current?.scrollIntoView({block:'start'}))
  }
  if(!current)return <LearningInstructions text={text} teacher={teacher}/>
  const next=()=>navigate(Math.min(active+1,sections.length-1),true)
  const cleanTitle = (title: string) => title.replace(/^\d+\.\s*/, '').split(' · ')[0]!
  const duration = (title: string) => title.split(' · ')[1]
  const currentScript=teaching&&!readOnly?script?.[cleanTitle(current.title)]:undefined
  const modeCopy={learn:'Build understanding with explanations, examples and concept checks.',practice:'Work independently: predict, run, test and reveal help only when you need it.',teach:'Lead the class with live coding, annotations and private teaching notes.'}
  return <section className={`guided-lesson mode-${mode}`} aria-label="Guided lesson">
    <div className="guided-header"><strong>Interactive Learning Studio</strong><span>{tracked?`${summary.passed}/${summary.required} concept checks passed`:`${complete.length}/${sections.length} sections reviewed`}</span></div>
    {!modeLocked&&!readOnly&&<div className="learning-mode-bar"><div className="learning-mode-switch" role="group" aria-label="Choose learning mode"><button type="button" aria-pressed={mode==='learn'} onClick={()=>setMode('learn')}><BookOpen size={16} aria-hidden="true"/> Learn</button><button type="button" aria-pressed={mode==='practice'} onClick={()=>setMode('practice')}><Code2 size={16} aria-hidden="true"/> Practice</button>{teacher&&<button type="button" aria-pressed={mode==='teach'} onClick={()=>setMode('teach')}><Presentation size={16} aria-hidden="true"/> Teach</button>}</div><p className="learning-mode-copy">{modeCopy[mode]}</p></div>}
    {(mode==='practice'||(teacher&&mode==='teach'))&&<aside className={`guided-mode-intro mode-intro-${mode}`} role="note"><Lightbulb size={18} aria-hidden="true"/><div><strong>{mode==='practice'?'Practice mode': 'Teach mode'}</strong><p>{modeCopy[mode]}</p></div></aside>}
    <progress value={tracked?summary.passed:complete.length} max={Math.max(1,tracked?summary.required:sections.length)} aria-label={tracked?'Concept checks passed':'Sections reviewed'}/>
    {tracked&&<><p className="work-meta">{coding?`Programming exercises: ${coding.passed}/${coding.required} required passed · ${lessonComplete(summary,coding)?'Lesson completed':'Lesson in progress'}`:'Concept checks are saved to your account. Practice code runs are not graded.'}</p>{saved.loading&&<p role="status">Loading saved answers…</p>}{saved.error&&<p role="alert">{saved.error} <button type="button" onClick={()=>void saved.load()}>Retry</button></p>}{!saved.loading&&!saved.error&&firstPending&&<button type="button" className="button compact secondary" onClick={()=>navigate(firstPending.section)}>Resume concept checks</button>}</>}
    <div className={`guided-layout${currentScript ? " has-teacher-notes" : ""}`}>
      <nav className="guided-nav" aria-label="Lesson sections">{sections.map((section, i) => <button type="button" key={i} aria-current={i === active ? 'step' : undefined} disabled={readOnly} onClick={() => navigate(i)}><span className="guided-step-number">{(tracked?sectionPassed(i):complete.includes(i)) ? <Check size={15} aria-label={tracked?'Concept checks passed':'Reviewed'}/> : i + 1}</span><span className="guided-step-name">{cleanTitle(section.title)}{duration(section.title) && <small>{duration(section.title)}</small>}</span></button>)}</nav>
      <div className="guided-main" ref={main}><section key={active} className="guided-content"><div className="guided-section-meta">Section {active+1} of {sections.length}{duration(current.title) ? ' · '+duration(current.title) : ''}</div><h2>{cleanTitle(current.title)}</h2><GuidedSectionBody markdown={current.markdown} teacher={teacher} mode={mode} sectionIndex={active} control={control} concepts={tracked?saved:undefined}/></section>
      <div className="guided-actions guided-pagination"><button type="button" className="button compact secondary" disabled={readOnly||active === 0} onClick={() => navigate(active - 1)}><ChevronLeft size={16} aria-hidden="true"/> Previous</button><button type="button" className="button compact" disabled={readOnly} onClick={next}>{active === sections.length - 1 ? (tracked?'Finish review':complete.includes(active) ? 'Reviewed' : 'Mark as reviewed') : 'Continue'}{active < sections.length - 1 && <ChevronRight size={16} aria-hidden="true"/>}</button></div></div>
      {currentScript&&<TeacherNotes key={active} script={currentScript} title={cleanTitle(current.title)}/>}
    </div><p className="work-meta">{readOnly?'This display follows the teacher.':teaching ? 'Live code, annotations and teacher notes are available during this session. Live code is not submitted to the class.' : tracked?'Your concept-check answers are saved. Complete required programming exercises to finish the lesson.':'Reading progress is tracked for this session. Submit your coding activity to save your work.'}</p></section>
}

import Markdown, { type Components } from 'react-markdown'
import { guidedSections, instructionBody, instructionSections, instructionTime } from '../utils/learningContent'

const titleComponents: Components = { p: ({ children }) => <h2>{children}</h2> }
const titleElements = ['p', 'strong', 'em', 'code']
// Only explicitly reviewed external teaching images are permitted.
const approvedLessonImages = new Set(['https://support.shoplineapp.com/hc/article_attachments/27191209252889',
  "https://upload.wikimedia.org/wikipedia/commons/f/f4/Euclidean_division_example.svg",
  "https://upload.wikimedia.org/wikipedia/commons/f/fb/Flowchart_if_then_else.jpg",
  "https://upload.wikimedia.org/wikipedia/commons/c/c6/Flowchart_while.jpg",
  "https://upload.wikimedia.org/wikipedia/commons/d/d7/Flowgorithm_Functions_Main.svg",
  "https://developers.google.com/static/edu/python/images/hello.png",
  "https://developers.google.com/static/edu/python/images/list2.png"
])
const lessonImages: Components = { img: ({ src, alt }) => typeof src === "string" && ( /^lesson-assets\/[a-z0-9-]+\.(svg|png|webp|jpe?g)$/.test(src) || approvedLessonImages.has(src)) ? <img className="lesson-illustration" src={approvedLessonImages.has(src) ? src : `${import.meta.env.BASE_URL}${src}`} alt={alt ?? ""} loading="lazy" decoding="async" referrerPolicy={approvedLessonImages.has(src) ? "no-referrer" : undefined}/> : <span>{alt}</span> }
const bodyElements = ['img', 'p', 'strong', 'em', 'code', 'pre', 'ol', 'ul', 'li', 'a', 'blockquote', 'hr', 'h2', 'h3', 'h4', 'br']

export function LearningInstructions({ text, teacher = false }: { text: string; teacher?:boolean }) {
  const components:Components = teacher ? {...lessonImages, pre:({children})=><details className="guided-reference"><summary>Show code example</summary><pre>{children}</pre></details>} : lessonImages
  const time = instructionTime(text)
  const separatorHelp = /registrations?/i.test(text) && /split\(\s*['"]\|['"]\s*\)|separated by (?:the )?`?\|/i.test(text)
  return <div className="learning-instructions">{time && <p className="filter-summary">Estimated time: {time}</p>}{separatorHelp && <p className="separator-help">The vertical bar <code>|</code> separates registrations. For example, <code>Billy|Kent</code> contains two registrations.</p>}{instructionSections(instructionBody(text)).map((section, index) => <section key={index} className="instruction-section"><Markdown components={titleComponents} allowedElements={titleElements} unwrapDisallowed>{section.title.replace(/\s+\|\s+/g, ' · ').replace(/\u2014/g, '-')}</Markdown><Markdown components={components} allowedElements={bodyElements} unwrapDisallowed>{section.markdown.replace(/\u2014/g, '-')}</Markdown></section>)}</div>
}
