import {describe,it,expect} from 'vitest'
import {emptyPresenter,patchExample,navigateSection,decodePresenter} from './presenterState'
describe('presentation state',()=>{
 it('preserves code and output across sections',()=>{
  const s=patchExample(emptyPresenter(),'0:1',{code:'print(42)',result:'42',revealed:true})
  const n=navigateSection(s,1,true)
  expect(n.active).toBe(1);expect(n.complete).toEqual([0]);expect(n.examples['0:1']?.result).toBe('42');expect(decodePresenter(JSON.parse(JSON.stringify(n)))).toEqual(n)
 })
 it('rejects malformed remote snapshots',()=>{
  expect(decodePresenter({active:2})).toBeNull()
  expect(decodePresenter({...emptyPresenter(),scroll:{block:'section',fraction:2}})).toBeNull()
  expect(decodePresenter({...emptyPresenter(),examples:{'0:1':{code:5}}})).toBeNull()
 })
})
