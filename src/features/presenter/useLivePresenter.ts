import {useCallback,useEffect,useRef,useState} from 'react'
import {supabase} from '../../lib/supabase/client'
import {decodePresenter,emptyPresenter,type PresenterState,type PresenterControl} from '../../utils/presenterState'
import {useIdeTabState} from '../../utils/useIdeTabState'
const table='cs_presenter_sessions'
const cols='id,lesson_id,state,revision,ended,expires_at'
type Row={id:string;lesson_id:string;state:unknown;revision:number;ended:boolean;expires_at:string}
export function useLivePresenter(lessonId:string,ownerId:string,followId:string, syncTabs:boolean){
 const scope=syncTabs&&!followId&&ownerId?JSON.stringify(['guided-lesson',ownerId,lessonId]):undefined
 const [teacherState,setTeacherState]=useIdeTabState<PresenterState>(scope,'state',emptyPresenter())
 const [displayState,setDisplayState]=useState<PresenterState>(emptyPresenter)
 const state=followId?displayState:teacherState
 const [sessionId,setSessionId]=useState('')
 const [status,setStatus]=useState('')
 const [busy,setBusy]=useState(false)
 const [ready,setReady]=useState(false)
 const [ended,setEnded]=useState(false)
 const latest=useRef(state),active=useRef(''),sent=useRef(''),rev=useRef(0),saving=useRef(false),retry=useRef(0)
 useEffect(()=>{latest.current=state},[state])
 const start=async()=>{
  if(busy||sessionId||followId||!ownerId)return
  setBusy(true);setStatus('Starting live sync…')
  try{
   // Only this owner's ended/expired sessions are removed.
   const cleanup=await supabase.from(table).delete().eq('owner_id',ownerId).or('ended.eq.true,expires_at.lt.'+new Date().toISOString())
   if(cleanup.error)throw cleanup.error
   const snapshot=latest.current
   const {data,error}=await supabase.from(table).insert({owner_id:ownerId,lesson_id:lessonId,state:snapshot}).select(cols).single()
   if(error||!data)throw error??new Error('Session unavailable')
   rev.current=Number(data.revision);sent.current=JSON.stringify(snapshot);active.current=data.id;setSessionId(data.id);setStatus('Live sync on')
   return data.id as string
  }catch{setStatus('Could not start live sync. Try again.')}finally{setBusy(false)}
 }
 const stop=async()=>{
  if(!sessionId||busy)return
  active.current='';setBusy(true);setStatus('Ending session…')
  try{
   const {error}=await supabase.from(table).update({ended:true,state:{}}).eq('id',sessionId).eq('owner_id',ownerId).select('id').single()
   if(error)throw error
   setSessionId('');setStatus('Live sync off')
  }catch{active.current=sessionId;setStatus('Could not stop live sync. Retry Stop.')}finally{setBusy(false)}
 }
 useEffect(()=>{
  if(!sessionId||followId)return
  let disposed=false
  const flush=async()=>{
   if(disposed||active.current!==sessionId||saving.current||Date.now()<retry.current)return
   const snapshot=latest.current,encoded=JSON.stringify(snapshot)
   if(encoded===sent.current)return
   // Leave room for PostgreSQL JSONB's formatted representation.
   if(new TextEncoder().encode(encoded).length>180000){
    setStatus('This lesson state is too large to share. Clear some ink or output to resume.')
    retry.current=Date.now()+1000
    return
   }
   saving.current=true
   try{
    const {data,error}=await supabase.from(table).update({state:snapshot,revision:rev.current+1}).eq('id',sessionId).eq('owner_id',ownerId).eq('ended',false).gt('expires_at',new Date().toISOString()).select('revision').maybeSingle()
    if(disposed||active.current!==sessionId)return
    if(error)throw error
    if(!data){active.current='';setSessionId('');setStatus('Session ended or expired. Start a new session.');return}
    rev.current=Number(data.revision);sent.current=encoded;setStatus('Live sync on')
   }catch{if(!disposed&&active.current===sessionId){retry.current=Date.now()+1000;setStatus('Sync interrupted · retrying')}}finally{saving.current=false}
  }
  const timer=window.setInterval(()=>void flush(),180)
  return()=>{disposed=true;window.clearInterval(timer)}
 },[sessionId,followId,ownerId])
 useEffect(()=>{
  if(!followId)return
  let disposed=false,seen=-1,reading=false,finished=false
  const accept=(row:Row)=>{
   if(disposed||finished||row.id!==followId||row.lesson_id!==lessonId)return
   if(row.ended||Date.parse(row.expires_at)<=Date.now()){finished=true;setEnded(true);setReady(false);setDisplayState(emptyPresenter());setStatus('Live session ended');return}
   const next=decodePresenter(row.state),version=Number(row.revision)
   if(!next||!Number.isFinite(version)||version<seen)return
   if(version>seen){seen=version;setDisplayState(next)}
   setReady(true);setStatus('Following teacher')
  }
  const refresh=async()=>{
   if(disposed||finished||reading)return
   reading=true
   try{
    const {data,error}=await supabase.from(table).select(cols).eq('id',followId).eq('lesson_id',lessonId).eq('owner_id',ownerId).maybeSingle()
    if(disposed||finished)return
    if(error){setStatus('Connection interrupted · reconnecting');return}
    if(!data){setReady(false);setStatus('Session unavailable or access denied');return}
    accept(data as Row)
   }catch{if(!disposed)setStatus('Connection interrupted · reconnecting')}finally{reading=false}
  }
  setReady(false);setEnded(false);setStatus('Connecting to live session…')
  const channel=supabase.channel('apu-presenter:'+followId).on('postgres_changes',{event:'UPDATE',schema:'public',table,filter:'id=eq.'+followId},p=>accept(p.new as Row)).subscribe(s=>{if(s==='SUBSCRIBED')void refresh();else if(s==='CHANNEL_ERROR'||s==='TIMED_OUT')setStatus('Reconnecting · checking for updates')})
  void refresh()
  const timer=window.setInterval(()=>void refresh(),1500)
  return()=>{disposed=true;window.clearInterval(timer);void supabase.removeChannel(channel)}
 },[followId,lessonId,ownerId])
 const update=useCallback<PresenterControl['setState']>(action=>{if(!followId)setTeacherState(action)},[followId,setTeacherState])
 const presentation:PresenterControl={state,setState:update,readOnly:!!followId,enabled:!!sessionId||!!followId||!!scope, syncTabs:!!scope}
 return {presentation,sessionId,status,busy,start,stop,ready,ended}
}
