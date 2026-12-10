import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { emptyPresenter, patchExample } from '../utils/presenterState'
import { GuidedLesson, LearningInstructions } from './LearningInstructions'

describe('readable learning instructions', () => {
  it('renders headings, emphasis and Python references as real formatting', () => {
    const html = renderToStaticMarkup(<LearningInstructions text={'## **Your mission**\n**Problem:** Clean every entry.\n\n1. Complete `clean_name(name)` so it **returns** a string.\n2. **Submit** your code.'}/>)
    expect(html).toContain('<h2><strong>Your mission</strong></h2>')
    expect(html).toContain('<strong>Problem:</strong>')
    expect(html).toContain('<code>clean_name(name)</code>')
    expect(html).toContain('<strong>returns</strong>')
    expect(html).not.toContain('**')
    expect(html).not.toContain('## ')
    expect(html.match(/<li>/g)).toHaveLength(2)
  })
  it('preserves literal input, fences and Python comments without turning them into instructions', () => {
    const html = renderToStaticMarkup(<LearningInstructions text={'## Example\n```python\n# EXPLAIN\nprint("  Billy| Kent ")\n# 1. Keep this comment\n```\n\nUse `input().split("|")` for registrations.'}/>)
    expect(html).toContain('# EXPLAIN')
    expect(html).toContain('# 1. Keep this comment')
    expect(html).toContain('  Billy| Kent ')
    expect(html).toContain('<pre><code class="language-python">')
    expect(html).not.toContain('<h2>EXPLAIN')
    expect(html).toContain('The vertical bar')
  })
  it('keeps prose after a list after that list', () => {
    const html = renderToStaticMarkup(<LearningInstructions text={'## Steps\n1. Clean a name.\n2. Print it.\n\nKeep every duplicate.'}/>)
    expect(html.indexOf('</ol>')).toBeLessThan(html.indexOf('Keep every duplicate.'))
  })
  it('does not execute HTML or allow javascript links', () => {
    const html = renderToStaticMarkup(<LearningInstructions text={'**Note:** <script>alert(1)</script>\n\n[Bad link](javascript:alert%281%29)'}/>)
    expect(html).not.toContain('<script>')
    expect(html).not.toContain('href="javascript:')
    expect(html).toContain('<strong>Note:</strong>')
  })
  it('does not describe unrelated Python pipes as registration separators', () => {
    const html = renderToStaticMarkup(<LearningInstructions text={'Calculate `a | b`.'}/>)
    expect(html).not.toContain('The vertical bar')
    expect(html).toContain('<code>a | b</code>')
  })
})

describe('guided lesson', () => {
  it('keeps annotation tools available while reducing default toolbar clutter for learners', () => {
    const demo = JSON.stringify({code:'print(4)',output:'4',explanation:'Print a number.'})
    const text = '# GUIDED LESSON\n## Check\n```demo\n'+demo+'\n```'
    const learner=renderToStaticMarkup(<GuidedLesson text={text}/> )
    expect(learner).toContain('Annotate')
    expect(learner).toContain('Follow Along')
    expect(learner).not.toContain('Teaching annotation tools')
    expect(renderToStaticMarkup(<GuidedLesson text={text} teacher/>)).toContain('Teaching annotation tools')
    const state = patchExample(emptyPresenter(),'0:1',{ink:[{id:'stroke',color:'#ffe066',width:4,points:[{x:10,y:20}]}]})
    const display = renderToStaticMarkup(<GuidedLesson text={text} teacher presentation={{state,setState:()=>{},enabled:true,readOnly:true}}/>)
    expect(display).toContain('stroke="#ffe066"')
    expect(display).not.toContain('Teaching annotation tools')
  })
  it('shows section navigation and a real formative check without exposing the answer', () => {
    const check = JSON.stringify({question:'What is the list length?',options:['2','3','4'],answer:1,feedback:'One object is added.'})
    const html = renderToStaticMarkup(<GuidedLesson text={'# GUIDED LESSON\n## Practice\nPredict first.\n```check\n'+check+'\n```\n## Apply\nFinish the activity.'}/>)
    expect(html).toContain('Check Your Understanding')
    expect(html).toContain('What is the list length?')
    expect(html).toContain('Apply')
    expect(html).toContain('0/2 sections reviewed')
    expect(html).not.toContain('One object is added.')
  })
  it('renders editable runnable Python with the answer initially hidden', () => {
    const demo = JSON.stringify({code:'print([1, 2] * 2)',output:'[1, 2, 1, 2]',explanation:'Repetition creates a longer list.'})
    const html = renderToStaticMarkup(<GuidedLesson text={'# GUIDED LESSON\n## Repeat\n```demo\n'+demo+'\n```'}/>)
    expect(html).toContain('Run code')
    expect(html).toContain('example.py')
    expect(html).toContain('guided-editor')
    expect(html).toContain('Show explanation')
    expect(html).not.toContain('Repetition creates a longer list.')
  })
})

describe('learning studio modes',()=>{
  const text='# GUIDED LESSON\n## Understand\nA variable stores a value.\n\n```demo\n'+JSON.stringify({code:'value = 3\nprint(value)',output:'3',explanation:'The variable refers to an integer.'})+'\n```\n## Check\nTry a concept check.'
  it('offers Learn and Practice to students, without exposing teacher-only mode',()=>{
    const html=renderToStaticMarkup(<GuidedLesson text={text}/>);
    expect(html).toContain('Choose learning mode');expect(html).toContain('Learn');expect(html).toContain('Practice');expect(html).not.toContain('Teach mode');expect(html).toContain('aria-pressed="true"><svg');
  })
  it('offers all three modes to teachers and defaults to Teach',()=>{
    const html=renderToStaticMarkup(<GuidedLesson text={text} teacher/>);
    expect(html).toContain('Learn');expect(html).toContain('Practice');expect(html).toContain('Teach');expect(html).toContain('Lead the class with live coding, annotations and private teaching notes.');expect(html).toContain('live.py');
  })
  it('practice mode focuses on exercises and keeps concept notes available on demand',()=>{
    const html=renderToStaticMarkup(<GuidedLesson text={text} initialMode="practice"/>);
    expect(html).toContain('Practice mode');expect(html).toContain('guided-practice-notes');expect(html).toContain('Review concept notes');expect(html).toContain('Reveal reference');expect(html).toContain('Run code');
  })
  it('locks a presenting teacher into Teach mode',()=>{
    const html=renderToStaticMarkup(<GuidedLesson text={text} teacher initialMode="practice" modeLocked/>);
    expect(html).toContain('mode-teach');expect(html).toContain('Teach mode');expect(html).not.toContain('Choose learning mode');expect(html).toContain('live.py');
  })
})

describe('actual guided lesson headings', () => {
  it('keeps all seven sections, including numbered headings and submission instructions', () => {
    const titles = ['Start here · 2 min','1. Nested lists and slices · 4 min','2. List operations and statistics · 4 min','3. Adding elements · 4 min','4. Removing elements · 3 min','5. Sorting and debugging · 3 min','Practice · 30 min']
    const content = '# GUIDED LESSON\n\n' + titles.map(title => '## '+title+'\n\nRead the example.\n\nSubmit your work.').join('\n\n')
    const html = renderToStaticMarkup(<GuidedLesson text={content}/>)
    expect(html).toContain('0/7 sections reviewed')
    expect(html).toContain('Nested lists and slices')
    expect(html).toContain('Sorting and debugging')
    expect(html).not.toContain('>Steps<')
    expect(html).not.toContain('>Before you submit<')
  })
})


describe('embedded lesson illustrations', () => {
  it('renders a local illustration with accessible alternative text', () => {
    const html = renderToStaticMarkup(<GuidedLesson text={'# GUIDED LESSON\n## Backup\n![Two save files](lesson-assets/game-save-backup.svg)'}/>)
    expect(html).toContain('lesson-assets/game-save-backup.svg')
    expect(html).toContain('alt="Two save files"')
    expect(html).toContain('lesson-illustration')
  })
  it('rejects external or unapproved image sources while preserving alternative text', () => {
    const html = renderToStaticMarkup(<GuidedLesson text={'# GUIDED LESSON\n## Backup\n![External image](https://example.com/tracker.png)'}/>)
    expect(html).not.toContain('src="https://example.com')
    expect(html).toContain('External image')
  })
})


describe('teacher live coding', () => {
  it('starts with a blank editor and hides reference examples and answers', () => {
    const demo = JSON.stringify({code:'print("SECRET_REFERENCE")',output:'SECRET_OUTPUT',explanation:'SECRET_EXPLANATION'})
    const html = renderToStaticMarkup(<GuidedLesson teacher text={'# GUIDED LESSON\n## Live\n```demo\n'+demo+'\n```'}/>)
    expect(html).toContain('live.py')
    expect(html).toContain('Show example')
    expect(html).toContain('Clear editor')
    expect(html).not.toContain('SECRET_REFERENCE')
    expect(html).not.toContain('SECRET_OUTPUT')
    expect(html).not.toContain('SECRET_EXPLANATION')
  })
  it('also hides plain Python code blocks in teacher guided lessons', () => {
    const html = renderToStaticMarkup(<GuidedLesson teacher text={'# GUIDED LESSON\n## Live\n```python\nprint("HIDDEN_PYTHON")\n```'}/>)
    expect(html).toContain('live.py')
    expect(html).toContain('Show example')
    expect(html).not.toContain('HIDDEN_PYTHON')
  })
  it('starts student editors blank, offers reference examples, and preserves standard code blocks', () => {
    const demo=JSON.stringify({code:'print("REFERENCE")',output:'REFERENCE',explanation:'Explanation'})
    const html=renderToStaticMarkup(<GuidedLesson text={'# GUIDED LESSON\n## Practice\n```demo\n'+demo+'\n```\n\n```python\nprint("STATIC_EXAMPLE")\n```'}/>)
    expect(html).toContain('example.py')
    expect(html).toContain('STATIC_EXAMPLE')
    expect(html).toContain('Show example')
    expect(html).toContain('Follow Along')
    expect(html).not.toContain('print(&quot;REFERENCE&quot;)')
    expect(html).not.toContain('print("REFERENCE")')
  })
})


describe('synchronized teaching script',()=>{
 it('shows teacher cues in a separate reference panel for the matching section, not in student view',()=>{
  const demo=JSON.stringify({code:'print(1)',output:'1',explanation:'Output'})
  const text='# GUIDED LESSON\n## 1. Live · 5 min\n\n```demo\n'+demo+'\n```\n## Other\nRead.'
  const script={Live:{intro:{say:['INTRO_CUE']},demos:[{type:['TYPE_CUE']}],closing:{ask:['EXIT_CUE']}},Other:{intro:{say:['OTHER_CUE']}}}
  const html=renderToStaticMarkup(<GuidedLesson teacher text={text} script={script}/>)
  expect(html).toContain('INTRO_CUE');expect(html).toContain('TYPE_CUE');expect(html).toContain('EXIT_CUE');expect(html).not.toContain('OTHER_CUE')
  expect(html).toContain('Teacher reference')
  expect(html.indexOf('TYPE_CUE')).toBeGreaterThan(html.indexOf('live.py'))
  const clean=renderToStaticMarkup(<GuidedLesson teacher text={text}/>)
  expect(clean).not.toContain('INTRO_CUE');expect(clean).not.toContain('Teacher reference');expect(clean).toContain('live.py')
  const student=renderToStaticMarkup(<GuidedLesson text={text} script={script}/>)
  expect(student).not.toContain('INTRO_CUE');expect(student).not.toContain('TYPE_CUE');expect(student).not.toContain('EXIT_CUE')
 })
})


describe('live presenter display',()=>{
 it('mirrors remote section, reveals and output, but never teacher notes',()=>{
  const demo=JSON.stringify({code:'print(7)',output:'7',explanation:'EXPLANATION'})
  const text='# GUIDED LESSON\n## First\nRead.\n## Second\n```demo\n'+demo+'\n```'
  const html=renderToStaticMarkup(<GuidedLesson teacher text={text} script={{Second:{intro:{say:['PRIVATE_NOTE']}}}} presentation={{state:{active:1,complete:[0],examples:{'1:1':{code:'print(7)',result:'7',running:false,revealed:true,showExample:true}},checks:{},scroll:{block:'section',fraction:0}},setState:()=>{},readOnly:true,enabled:true}}/>)
  expect(html).toContain('Section 2 of 2');expect(html).toContain('Reference example');expect(html).toContain('EXPLANATION');expect(html).toContain('This display follows the teacher.');expect(html).not.toContain('PRIVATE_NOTE');expect(html).toContain('disabled')
 })
})
