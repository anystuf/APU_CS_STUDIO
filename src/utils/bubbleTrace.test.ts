import {describe,it,expect} from 'vitest'
import {bubbleTrace,isSortSnapshot} from './selectionTrace'
describe('bubble sort simulation',()=>{
 it('moves the largest remaining value to the end on each pass',()=>{
  const input=[64,25,12,22,11], frames=bubbleTrace(input)
  expect(input).toEqual([64,25,12,22,11])
  expect(frames.filter(f=>f.phase==='compare')).toHaveLength(10)
  expect(frames.filter(f=>f.phase==='swap')).toHaveLength(9)
  expect(frames.filter(f=>f.phase==='pass')[0]?.values).toEqual([25,12,22,11,64])
  expect(frames.at(-1)).toMatchObject({values:[11,12,22,25,64],comparisons:10,swaps:9,finalized:5})
 })
 it('sorts negatives, duplicates, sorted arrays, singleton and empty arrays',()=>{
  for(const a of [[4,-2,4,0,7],[1,2,3],[3,2,1],[1],[]]){
   const f=bubbleTrace(a)
   expect(f.at(-1)?.values).toEqual([...a].sort((x,y)=>x-y))
   expect(f.at(-1)?.comparisons).toBe(a.length*(a.length-1)/2 || 0)
  }
 })
 it('uses bubble-specific frame limits',()=>{
  const values=[3,2,1], step=bubbleTrace(values).length-1
  expect(isSortSnapshot({values,step,algorithm:'bubble'})).toBe(true)
  expect(isSortSnapshot({values,step})).toBe(false)
  expect(isSortSnapshot({values,step:step+1,algorithm:'bubble'})).toBe(false)
 })
})