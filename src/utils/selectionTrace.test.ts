import {describe,it,expect} from 'vitest'
import {selectionTrace,isSortSnapshot} from './selectionTrace'
describe('selection sort simulation',()=>{
 it('tracks every comparison and finalized position without mutating input',()=>{
  const input=[64,25,12,22,11],frames=selectionTrace(input)
  expect(input).toEqual([64,25,12,22,11])
  expect(frames.filter(f=>f.phase==='compare')).toHaveLength(10)
  expect(frames.filter(f=>f.phase==='pass').map(f=>f.values)).toEqual([[11,25,12,22,64],[11,12,25,22,64],[11,12,22,25,64],[11,12,22,25,64]])
  expect(frames.at(-1)).toMatchObject({values:[11,12,22,25,64],comparisons:10,swaps:3,finalized:5})
 })
 it('handles duplicates, negatives, sorted, reversed, single and empty input',()=>{
  for(const values of [[4,-2,4,0,7],[1,2,3],[3,2,1],[1],[]]){
   const frames=selectionTrace(values), last=frames.at(-1)!
   expect(last.values).toEqual([...values].sort((a,b)=>a-b))
   expect(last.comparisons).toBe(values.length*(values.length-1)/2 || 0)
   expect(last.finalized).toBe(values.length)
  }
 })
 it('validates bounded remote state',()=>{
  expect(isSortSnapshot({values:[1,-2],step:0})).toBe(true)
  expect(isSortSnapshot({values:[1,-2],step:99})).toBe(false)
  expect(isSortSnapshot({values:[1.5],step:0})).toBe(false)
  expect(isSortSnapshot({values:[],step:0})).toBe(false)
 })
})