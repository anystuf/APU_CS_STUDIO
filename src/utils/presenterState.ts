import type {Dispatch,SetStateAction} from 'react'
export type ExampleState={code:string;result:string;running:boolean;revealed:boolean;showExample:boolean}
export type PresenterState={active:number;complete:number[];examples:Record<string,ExampleState>;checks:Record<string,number|null>;scroll:{block:string;fraction:number}}
export type PresenterControl={state:PresenterState;setState:Dispatch<SetStateAction<PresenterState>>;readOnly:boolean;enabled:boolean}
export const emptyExample=(code=''):ExampleState=>({code,result:'',running:false,revealed:false,showExample:false})
export const emptyPresenter=():PresenterState=>({active:0,complete:[],examples:{},checks:{},scroll:{block:'section',fraction:0}})
export function patchExample(s:PresenterState,key:string,patch:Partial<ExampleState>):PresenterState{return {...s,examples:{...s.examples,[key]:{...(s.examples[key]??emptyExample()),...patch}}}}
export function navigateSection(s:PresenterState,index:number,review=false):PresenterState{return {...s,active:index,complete:review&&!s.complete.includes(s.active)?[...s.complete,s.active]:s.complete,scroll:{block:'section',fraction:0}}}
function obj(x:unknown):x is Record<string,unknown>{return x!==null&&typeof x==='object'&&!Array.isArray(x)}
export function decodePresenter(x:unknown):PresenterState|null{
 if(!obj(x)||!Number.isInteger(x.active)||Number(x.active)<0||!Array.isArray(x.complete)||!x.complete.every(v=>Number.isInteger(v)&&v>=0)||!obj(x.examples)||!obj(x.checks)||!obj(x.scroll))return null
 if(typeof x.scroll.block!=='string'||typeof x.scroll.fraction!=='number'||!Number.isFinite(x.scroll.fraction)||x.scroll.fraction<0||x.scroll.fraction>1)return null
 for(const [k,e] of Object.entries(x.examples))if(!/^\d+:\d+$/.test(k)||!obj(e)||typeof e.code!=='string'||typeof e.result!=='string'||typeof e.running!=='boolean'||typeof e.revealed!=='boolean'||typeof e.showExample!=='boolean')return null
 for(const [k,v] of Object.entries(x.checks))if(!/^\d+:\d+$/.test(k)||(v!==null&&(!Number.isInteger(v)||Number(v)<0)))return null
 return x as PresenterState
}
