import { useCallback,useEffect,useState } from 'react'
import { supabase } from '../../lib/supabase/client'
import type { ConceptAttempt,GuidedCheck } from '../../utils/conceptProgress'
export function useConceptAttempts(lessonId?:string,studentId?:string,poll=false){
 const [rows,setRows]=useState<ConceptAttempt[]>([])
 const [loading,setLoading]=useState(Boolean(lessonId))
 const [error,setError]=useState('')
 const load=useCallback(async()=>{
  if(!lessonId)return
  try{
   const all:ConceptAttempt[]=[]
   for(let offset=0;;offset+=500){
    let query=supabase.from('cs_concept_check_attempts').select('*').eq('lesson_id',lessonId)
    if(studentId)query=query.eq('student_id',studentId)
    const r=await query.order('id').range(offset,offset+499)
    if(r.error)throw r.error
    all.push(...(r.data??[]) as ConceptAttempt[])
    if((r.data??[]).length<500)break
   }
   setRows(old=>{const result=new Map(all.map(r=>[r.id,r]));for(const r of old)if(r.lesson_id===lessonId&&!result.has(r.id))result.set(r.id,r);return [...result.values()]})
   setError('')
  }catch{setError('Could not load saved concept checks. Retry to reconnect.')}finally{setLoading(false)}
 },[lessonId,studentId])
 useEffect(()=>{void load();if(poll&&lessonId){const timer=window.setInterval(()=>void load(),10000);return()=>window.clearInterval(timer)}},[load,poll,lessonId])
 const submit=async(data:GuidedCheck,choice:number)=>{
  if(!lessonId||!studentId)throw new Error('Sign in to save your answer.')
  const r=await supabase.from('cs_concept_check_attempts').insert({lesson_id:lessonId,student_id:studentId,check_data:data,choice}).select('*').single()
  if(r.error)throw r.error
  const row=r.data as ConceptAttempt
  setRows(old=>old.some(x=>x.id===row.id)?old:[...old,row])
  return row
 }
 return {rows:rows.filter(r=>r.lesson_id===lessonId&&(!studentId||r.student_id===studentId)),loading,error,load,submit}
}
