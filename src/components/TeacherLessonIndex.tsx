import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, Monitor, ClipboardCheck } from 'lucide-react'
import type { Activity, Lesson, Module } from '../types/classroom'
import { displayTitle } from '../utils/learningContent'
import './teacher-lessons.css'

export function TeacherLessonIndex({courseId, modules, lessons, activities}: {courseId:string;modules:Module[];lessons:Lesson[];activities:Activity[]}) {
  const [search,setSearch]=useState('')
  const [moduleId,setModuleId]=useState('all')
  const [status,setStatus]=useState('published')
  const recent = [...lessons].filter(l=>l.status==='published'&&modules.some(m=>m.id===l.module_id&&m.status==='published')).sort((a,b)=>(b.created_at??'').localeCompare(a.created_at??''))[0]
  const matches=(l:Lesson)=>(status==='all'||l.status===status)&&(moduleId==='all'||l.module_id===moduleId)&&`${l.title} ${activities.filter(a=>a.lesson_id===l.id).map(a=>a.title).join(' ')}`.toLowerCase().includes(search.toLowerCase().trim())
  const actions=(l:Lesson)=><div className="teacher-lesson-actions"><Link className="button compact" to={`/teacher/lesson/${l.id}`}><BookOpen size={16}/> View lesson</Link><Link className="button secondary compact" to={`/teacher/lesson/${l.id}?present=1`}><Monitor size={16}/> Present</Link><Link className="button secondary compact" to={`/teacher/course/${courseId}/progress?lesson=${l.id}`}><ClipboardCheck size={16}/> Student progress</Link>{activities.some(a=>a.lesson_id===l.id&&a.status==='published'&&a.activity_type==='coding')&&<Link className="button secondary compact" to={`/teacher/lesson/${l.id}?exercises=1`}>Programming exercises</Link>}</div>
  return <section className="teacher-lesson-index">
    {recent&&<article className="panel teacher-current"><p className="eyebrow">RECENTLY ADDED PUBLISHED LESSON</p><h2>{displayTitle(recent.title)}</h2><p>{modules.find(m=>m.id===recent.module_id)?.title} · {activities.filter(a=>a.lesson_id===recent.id&&a.status==='published').length} published activities</p><p className="filter-summary">Recently created content, not a confirmed teaching session.</p>{actions(recent)}</article>}
    <h2>All lessons</h2>
    <div className="teacher-lesson-filters"><label className="field">Find a lesson<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Lesson or activity title"/></label><label className="field">Chapter<select value={moduleId} onChange={e=>setModuleId(e.target.value)}><option value="all">All chapters</option>{modules.map(m=><option key={m.id} value={m.id}>{m.title}</option>)}</select></label><label className="field">Status<select value={status} onChange={e=>setStatus(e.target.value)}><option value="published">Published</option><option value="draft">Draft</option><option value="archived">Archived</option><option value="all">All statuses</option></select></label></div>
    {modules.map(m=>{const rows=lessons.filter(l=>l.module_id===m.id&&matches(l));return rows.length>0&&<details className="teacher-chapter" key={m.id} open={m.id===recent?.module_id||moduleId!=='all'||!!search}><summary>{displayTitle(m.title)} <small>{rows.length} lessons · {m.status}</small></summary>{rows.map(l=><article key={l.id} className="teacher-lesson-row"><div><h3>{displayTitle(l.title)}</h3><p>{l.status} · {activities.filter(a=>a.lesson_id===l.id&&a.status==='published').length} published activities</p></div>{actions(l)}</article>)}</details>})}
    {!lessons.some(matches)&&<p>No matching lessons.</p>}
  </section>
}
