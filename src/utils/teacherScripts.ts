// Teaching cues are keyed by the published lesson's section titles, not their position.
export type TeachingCue = { say?: string[]; ask?: string[]; type?: string[]; draw?: string[]; expected?: string[] }
export type SectionScript = { intro?: TeachingCue; demos?: TeachingCue[]; closing?: TeachingCue }
export type LessonScript = Record<string,SectionScript>
export const lessonScripts:Record<string,LessonScript> = {
 'e1d140c5-55a9-4bcd-b599-6b5a67106268': {
  'Two ways to combine lists': {
   intro:{say:["Hey, everyone! How's it going? Yesterday we worked with a bunch of list operations. I went through some of your submissions, and some of you solved the same problem in different ways. That's totally fine."],ask:["How can we combine our current grades with two new grades?"]},
   demos:[{say:["Let's try the first approach. Notice that the updated list has five grades, but the original still has three.","Now what if we use extend instead? Both approaches give us five grades, but are they doing the same thing?"],type:["Create grades and new_grades. Write updated = grades + new_grades, then print both lists. Run before adding the extend example.","Add grades.extend(new_grades) and print grades. Run again."],draw:["Use the comparison illustration after running: one approach creates a new list; the other changes the original."],expected:["Concatenation keeps grades unchanged; extend modifies it."]}],
   closing:{say:["Remember sort() and sorted()? Same idea. That brings us to objects and references."]}
  },
  'Objects, references and aliasing': {
   intro:{say:["We've been creating variables since the beginning of the course. But what actually happens when we create one? Python creates a list object, and grades is the name we use to access it.","Think of a contact on your phone. The contact name helps you find someone's information; the name isn't the person."]},
   demos:[
    {say:["Imagine I'm working on a grading system. I want to experiment with bonus points without touching the official data.","Wait a second. That's weird, isn't it? I only added 100 to the backup. Why did the original change?"],type:["Write grades = [75, 82, 90], then backup = grades. Stop here and ask for predictions.","Append 100 through backup; print Original and Backup. Run."],ask:["Have I created two separate lists? What do you think we'll see?"],draw:["Draw grades and backup pointing to one list. Introduce object, reference, then aliasing after the prediction."],expected:["Both lists display [75, 82, 90, 100]. Two names, one object."]},
    {say:["Think about Google Docs. If two people open the same link, they access the same document. If one makes a change, the other can see it. The illustration is an analogy for shared references.","It works both ways because there aren't two separate lists."],ask:["If one person edits the document, will the other see it? If I change grades instead of backup, what happens to backup?"],type:["In this separate editor, recreate the preceding setup, then change grades[0] to 50 and print backup."],expected:["[50, 82, 90, 100]"]}
   ],
   closing:{ask:["How many list objects do grades and backup refer to? Ask students to explain, not just vote."]}
  },
  'Equality, identity and mutation': {
   intro:{say:["Can two different objects contain exactly the same information? What do we actually mean by 'same'?"]},
   demos:[
    {type:["Create a and b as separate lists [10, 20, 30]. Ask if they're the same. Add print(a == b) and print(a is b). Run."],say:["The double equals sign checks equality. The keyword is checks identity: the exact same object."],expected:["True, then False."]},
    {say:["Imagine you and your friend have identical worksheets. If you write on yours, does your friend's worksheet change? Same contents, different objects.","Now b refers to the same list as a. Changing an existing object is called mutation. Lists are mutable, which means their contents can change."],type:["Recreate a and b, then assign b = a. Print both comparisons. Run.","Change b[0] to 99 and print both lists."],draw:["Draw two separate lists first, then redirect the b arrow to a. Use the worksheet illustration before this comparison."],expected:["Both comparisons become True. Both lists display [99, 20, 30]."]}
   ],
   closing:{ask:["If two lists have the same values, does that automatically mean they're the same object?"]}
  },
  'Making a real backup': {
   intro:{type:["December 3 continuation: 0–5 review Section 3; 5–20 copying and slicing; 20–30 functions; 30–45 practice; 45–50 exit. Keep the textbook section order and treat extra examples as self-study if needed."],say:["Do you guys play games where you can create multiple save files? Maybe you want to try something risky or experiment with your inventory. You don't want to lose your progress."],ask:["What do you normally do before trying something risky?"],draw:["Point out the original save and the working copy in the game illustration."]},
   demos:[
    {say:["Let's build a very simplified version of that idea in Python. Based on what we just learned, is this actually a backup?","Beautiful. Now we can experiment with the copied inventory without changing the original."],type:["Create inventory with Sword, Potion and Shield. Start by typing backup = inventory, then stop for predictions.","Replace that line with backup = inventory.copy(). Append Gem, print both lists, then print(inventory is backup). Run."],expected:["The original has three items; the backup has four. Identity is False."]},
    {say:["Remember slicing? Leaving both boundaries empty takes everything and creates a new outer list. Both approaches are shallow copies. Nested mutable items can still be shared, but we won't go into deep copying today."],type:["Create a = [1, 2, 3]. Set b = a[:], append 4 to b, then print both."],draw:["Write assignment: shared object; copy() and [:]: new outer list."],expected:["[1, 2, 3] and [1, 2, 3, 4]."]}
   ],
   closing:{ask:["Which approach would you choose to protect the original gradebook?"]}
  },
  'Lists and functions': {
   intro:{say:["Alright, guys. Remember functions? A parameter is what the function expects to receive. An argument is what we actually supply when calling the function. Point to the two names in the definition and the actual values in the call."],ask:["Can a function change something without returning anything?"]},
   demos:[
    {type:["Define add_score(grades) with grades.append(100). Create scores, call the function and print scores. Pause before running."],say:["There's no return statement, but the parameter grades refers to the same list as scores. A change beyond returning a result is a side effect. Sometimes that's exactly what we want."],draw:["Use the shared-list function illustration; draw two arrows to the same list."],expected:["[75, 82, 90, 100]"]},
    {say:["Remember why sort returns None? Changing something and returning something are two different actions. Sorting worked; the method simply doesn't return the sorted list."],type:["Create scores = [85, 70, 95]. Assign result = scores.sort(), print scores and result."],expected:["[70, 85, 95], then None."]},
    {ask:["How can we update the data without modifying the original list?"],say:["First make a copy, then modify the copy, and finally return it. Now we can use the new list outside the function."],type:["Define add_score(grades, new_score), copy grades into updated, append new_score and return updated.","Create scores, call the function with 100, and print scores and result."],expected:["The original has three grades; the returned list has four."]}
   ],
   closing:{say:["The textbook pop_first example shows that a function can change a list AND return a value. Use it only if time permits. If students are still struggling with aliasing, defer extra examples rather than reducing independent practice time."],ask:["Why does assigning the result of remove() or sort() back to the list cause a problem?"]}
  },
  'Gradebook Simulator': {
   intro:{say:["Alright, enough talking from me. It's your turn. Imagine you're developing a feature for a school's grading system. Create an updated version of the grades while keeping the original safe.","Don't just try to get the correct output. I want you to understand why the original stays unchanged. Try a different score, then restore the required data before submitting."],type:["Protect the full 15 minutes. Open the existing CORE activity. CHALLENGE and STRETCH are optional."],ask:["What's the first thing we need to protect?","How many list objects have you actually created?","What does that method return?","Your test passed. Walk me through your code: why does it work?"]},
   closing:{say:["Support students who need the previous list-method activity; don't assume missing submissions mean low ability. Give early finishers the reusable function challenge or the optional multi-case transfer activity. Ask students to explain why the original remains unchanged; review the comment manually."]}
  },
  'Exit ticket and next lesson': {
   intro:{say:["Alright, let's wrap things up. Before you go, I have a quick question."]},
   demos:[
    {type:["Create a, b = a and c = a.copy(). Append 4 to b. Write the two print statements but don't run yet."],ask:["Without running it, what are we going to get? Why are the results different?"],expected:["[1, 2, 3, 4] and [1, 2, 3]. a and b share one list; c is separate."]},
    {say:["Only if time and understanding allow: there's still one problem with our gradebook. Whose grades are these? Wouldn't it be nice to find a grade using someone's name?"],type:["Show the list, then the dictionary with three names and grades. Print the value for Jessie."],expected:["95. A dictionary associates keys with values. Save the full topic for next lesson."]}
   ],
   closing:{say:["Good job today, everyone. See you next class!"]}
  },
  'Optional review: sorting, joining and collections': {intro:{say:["This is self-study revision, not part of today's 50-minute teaching sequence. Revisit only if a student needs support."]}}
 }
}
