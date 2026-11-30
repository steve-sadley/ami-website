# CPD integrity: making read and watch items hard to answer with AI

Agreed by Steve on 30 November 2026, for the new site's CPD section at launch
on 1 January 2027. It applies to every "read and answer" and "watch and answer"
item (0041) and replaces the temporary seminar page at ami-cpd-webinar.pages.dev
once that closes on 28 February 2027.

The aim is not to make AI use impossible, which cannot be done. It is to make
cheating more effort than doing the CPD properly, and to give the office
evidence to act on.

## The seven measures

1. **Questions answerable only from the item.** Ask about what the speaker said,
   showed or argued (their examples, their table, their warnings, what was on a
   slide), not published facts an AI can find with a search. A guide for the
   office goes in the admin app beside the question editor, with good and bad
   examples. Slides are needed to write questions about what was on screen.

2. **Recordings on domain-locked Vimeo, not YouTube.** Vimeo with domain privacy
   plays only on ami.uk.com, with no public link and no public captions for an
   AI tool to read. 0041 already stores `vimeo_id` and /learn already watches
   Vimeo, so this is the existing route. YouTube stays possible for public
   recordings that carry no CPD.

3. **Questions inside the recording.** The office sets checkpoints (a time in
   the video and the question for it). The video pauses there and the question
   must be answered within a time limit (default 60 seconds, a setting) before
   it carries on. A missed checkpoint counts as wrong. The answer is sent to the
   server at the time, so the order and the timing are recorded server side.
   Read and answer items keep their questions at the end.

4. **A question bank, drawn and shuffled.** Each item holds 10 to 12 questions;
   each attempt draws a set number (default 5) at random, and the options are
   shuffled. The server remembers which questions and which order it issued, and
   marks only those. A second attempt draws again.

5. **One short reflection.** "In two or three sentences, how does this affect
   your own work?" Minimum 30 words, maximum 200. Required for the points.

6. **A declaration under the Code of Conduct.** Before submitting, the member
   ticks: "I watched (or read) this myself and answered the questions without
   help from another person or an AI tool. I understand that a false declaration
   is a matter for the Code of Professional Conduct." Recorded with the attempt.

7. **AI review of every submission, as triage.** The Worker sends the reflection,
   with the item's transcript or text, to Claude, which returns "fine" or "worth
   a look" and one line saying why: does it refer to what was actually in the
   item, is it specific, is it generic padding. Alongside, checks that need no
   AI: time taken to answer, the video's watched time against its length,
   identical answer patterns or near-identical reflections from colleagues at
   the same employer. "Fine" goes straight through and points are awarded;
   "worth a look" is held for the office, who decide. Built on the AI review
   already in 0043 (same key, same versioned guide, same "AI assisted" marking).

## Rules that go with it

- **AI never fails anybody.** AI detection is unreliable and wrongly flags real
  people, particularly those writing in a second language. A flag is a reason
  for a person to look, never a decision.
- Claude is sent the item and the reflection, never the member's name or email.
- The privacy notice gets one line: reflections are checked by an AI service
  (Anthropic) on AMI's behalf, and are not used to train its models.
- Not done, deliberately: blocking copy, showing questions as pictures, tab
  switching detection. Each is defeated in seconds and treats members as
  suspects.
- The seminar of 26 November 2026 is loaded into the new section with event key
  `ami-seminar-2026-11-26`, so nobody who earned its points on the temporary
  page can earn them again.

## Order of work, to finish before 1 January

1. Question bank, draw and shuffle, server side issue and marking (4).
2. Reflection and declaration on every item (5, 6).
3. AI triage and the non-AI checks, with the office queue (7).
4. Checkpoints in the Vimeo player (3).
5. The office guide for writing questions, then the seminar recordings moved
   to domain-locked Vimeo and given a bank of 10 to 12 questions each from the
   slides (1, 2).
