export type SortSnapshot = { values: number[]; step: number }
export type SortFrame = { values: number[]; i: number; j: number | null; min: number | null; previousMin: number | null; finalized: number; comparisons: number; swaps: number; phase: 'start' | 'compare' | 'pass' | 'done'; message: string }

export const defaultSort = (): SortSnapshot => ({ values: [64,25,12,22,11], step: 0 })
export function selectionTrace(input: readonly number[]): SortFrame[] {
  const values = [...input]
  const n = values.length
  const frames: SortFrame[] = []
  let comparisons = 0, swaps = 0
  const add = (i: number, j: number | null, min: number | null, previousMin: number | null, finalized: number, phase: SortFrame['phase'], message: string) =>
    frames.push({ values: [...values], i, j, min, previousMin, finalized, comparisons, swaps, phase, message })
  add(0,null,n ? 0 : null,null,0,'start','Start with the first unsorted position. Assume its value is the minimum.')
  for (let i = 0; i < n - 1; i++) {
    let min = i
    for (let j = i + 1; j < n; j++) {
      const previous = min
      const smaller = values[j]! < values[min]!
      comparisons++
      if (smaller) min = j
      add(i,j,min,previous,i,'compare',smaller
        ? values[j]+' < '+values[previous]+': update min_index to '+j+'.'
        : values[j]+' >= '+values[previous]+': keep min_index at '+min+'.')
    }
    if (min !== i) {
      const a = values[i]!, b = values[min]!
      values[i] = b; values[min] = a; swaps++
      add(i,null,i,min,i+1,'pass','Swap '+a+' and '+b+'. Position '+i+' is finalized.')
    } else {
      add(i,null,i,i,i+1,'pass','The minimum is already at position '+i+'. No swap is needed.')
    }
  }
  add(Math.max(0,n-1),null,null,null,n,'done','Sorting complete. Every element is in ascending order.')
  return frames
}
export function isSortSnapshot(x: unknown): x is SortSnapshot {
  if (!x || typeof x !== 'object') return false
  const v = x as SortSnapshot
  return Array.isArray(v.values) && v.values.length >= 1 && v.values.length <= 8 &&
    v.values.every(n => Number.isInteger(n) && n >= -99 && n <= 999) &&
    Number.isInteger(v.step) && v.step >= 0 && v.step < selectionTrace(v.values).length
}
