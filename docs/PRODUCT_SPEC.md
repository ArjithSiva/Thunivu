# Thunivu (Syllabus TalkRooms) – Product Spec

> Where this spec and PLAN.md differ on technology or scope, PLAN.md wins.

_v2: verified against the original plan; adds Peer-Appreciation Badges and the AI Viva Simulator; see Appendix A for the verification log._

## 1. Problem Statement

First-year engineering students from Tamil-medium / government schools often reach college with:

- Good *conceptual* understanding (in Tamil) of physics, maths, CS, etc.
- Adequate *receptive* English (can follow slides, read basic notes).
- Very weak *productive* academic English (speaking/writing independently).

In school, “English medium” typically means:

- Teacher explains in Tamil.
- Students memorize English notes and answers.
- Exams reward reproduction, not independent explanation.

So when these students enter B.E./B.Tech programs where:

- Lectures, labs, and exams are in English.
- Vivas and project reviews require spontaneous explanation.
- Peer/teacher interactions assume spoken academic English.

…they freeze:

- Cannot explain known concepts in English during vivas, labs, or tutorials.
- Rely on memorized sentences; break down when questions deviate.
- Feel shame and anxiety speaking in front of fluent peers.
- Avoid participation, which worsens skill gap over the semester.

Existing college language support (if any) is:

- Generic “communication skills” classes not tied to real syllabus content.
- One-way lectures about grammar and soft skills.
- No frequent, low-risk practice in *speaking* real engineering content.

There is no scalable system for:

- Daily or weekly micro-practice in *syllabus-aligned* academic English.
- Safe, peer-based speaking spaces without fear of judgment.
- Real-time scaffolding that converts Tamil thoughts into structured English speech on the spot.

This leads directly to poor performance in vivas, presentations, and placement interviews, despite strong technical potential—especially among Tamil-medium and 7.5% quota students.


## 2. Solution Overview – “Syllabus TalkRooms”

Syllabus TalkRooms is a web/mobile platform that acts as a lightweight, always-available “speaking lab” for engineering students.

Core idea:

- Match small peer groups (3–4 students) taking the same subject/unit.
- Run short, structured “speaking circles” around real syllabus topics.
- Use **roles**, **timers**, **auto-transcripts**, and **guided prompts** to simulate viva/presentation conditions—but in a low-pressure, peer-only setting.
- Integrate a **Bilingual Thought Scaffolder** (from Concept2English Studio) that lets students type/say their idea in Tamil and instantly see:
  - Organized English outlines.
  - Key technical vocabulary.
  - Sentence starters and transitions.
- Allow anonymous participation via **Avatar-Based Peer Rooms** to reduce fear of embarrassment.
- Recognize effort and growth through **Peer-Appreciation Badges** – anonymous, positive-only badges that peers give each other at the end of every session.
- Let students rehearse privately first with an **AI Viva Simulator** – a solo AI examiner that asks viva-style questions before they join a live circle.

The platform shifts students from memorizing written notes to actually *thinking and speaking* engineering concepts in English, with real-time support and feedback on clarity and structure.


## 3. Target Users

### Primary Users

**First-year engineering students** in Tamil Nadu who:

- Studied most of Classes 6–12 in Tamil-medium or government schools.
- Can understand engineering concepts in Tamil but struggle to speak about them in English.
- Experience anxiety or “blank mind” moments during:
  - Lab vivas.
  - Tutorials and Q&A.
  - Seminar/paper presentations.
  - Internal assessments involving oral explanations.

Needs:

- Safe, non-judgmental space to practice English speaking on *actual syllabus content*.
- Frequent, bite-sized opportunities (10–20 minutes) to practice.
- Immediate scaffolding when they get stuck in English but know the answer in Tamil.
- Actionable feedback on how clearly and logically they are explaining ideas.

### Secondary Users

- **College English / Communication Skills faculty**:
  - Need tools to support students beyond limited classroom hours.
  - Want data on students’ progress and common issues.
- **Subject faculty (Physics, Mechanics, CS, etc.)**:
  - Want students to express understanding clearly in English during labs and exams.
  - Might share topic lists and question banks for TalkRooms.
- **Academic support cells / Placement cells**:
  - Want students to be viva- and interview-ready by 3rd/4th year.


## 4. Key Features

You must include all of these in the prototype.

1. **Guided Speaking Circles**
   - Auto-matched groups of 3–4 students on the same subject/unit.
   - Structured speaking sessions with:
     - Clear topic selection (e.g., “Unit 2 – Newton’s Laws in Engineering Mechanics”).
     - Turn-taking logic.
     - Role assignments per round.
   - Built-in room facilitator (bot) to:
     - Explain the activity.
     - Start/stop timers.
     - Prompt next speaker/role.
     - Encourage everyone to speak.

2. **Timed Speaking Prompts**
   - Short, time-bound prompts (30–120 seconds) like:
     - “Explain Hooke’s Law and give one practical example from civil engineering.”
     - “As a lab assistant, how would you warn a junior about this circuit safety issue?”
   - Countdown timers visible to all participants.
   - Different difficulty levels:
     - Level 1: Define and give one example.
     - Level 2: Compare/contrast two concepts.
     - Level 3: Apply concept to a mini problem.
   - Random or instructor-curated prompt sets per subject/unit.

3. **Role Cards for Structured Interaction**
   - Each session/round assigns roles such as:
     - **Explainer** – explains the concept/problem in English.
     - **Questioner** – asks clarification or extension questions.
     - **Summarizer** – summarizes key points in clear, short English.
   - Role cards appear on each user’s screen with sample phrases:
     - Explainer: “The main idea of this concept is…”, “First, we consider…”
     - Questioner: “Can you explain why…?”, “What will happen if…?”
     - Summarizer: “In summary, we discussed…”, “The key difference is…”
   - Automatic role rotation each round so everyone practices all 3 roles.

4. **Speech-to-Text Transcripts**
   - Real-time speech-to-text for each participant’s audio contributions.
   - Session log showing:
     - Who spoke.
     - Approximate speaking duration.
     - Text transcript for each turn.
   - Export or view after session for reflection:
     - Highlighted filler words (“uh”, “like”, “actually”).
     - Long pauses or incomplete sentences (where possible).
   - Privacy controls: the live transcript is visible to the room during the session; afterwards each student can view/download only their own transcript (group logs are not shared); identifiable data is anonymized in analytics.

5. **Feedback on Clarity and Structure**
   - Automated, post-session feedback based on transcripts:
     - **Clarity**:
       - Average sentence length.
       - Overuse of vague terms (“thing”, “stuff”, “this one”).
       - Use of key technical terms from topic glossary.
     - **Structure**:
       - Presence of introduction, body, conclusion markers (e.g., “First…”, “Next…”, “Finally…”).
       - Logical connectors (“therefore”, “however”, “because”).
   - Simple scorecards per session:
     - Clarity: 1–5.
     - Structure: 1–5.
     - Suggested 2–3 improvements.
   - Example feedback snippet:
     - “Good use of the terms ‘stress’ and ‘strain’. Try adding a short summary sentence like: ‘So, in simple words…’ at the end of your explanation.”

6. **Bilingual Thought Scaffolder** (Live safety net)
   - Integrated “panic button” in each room:
     - If a student freezes, they tap “Need Help” or press a key.
   - Input options:
     - Type in Tamil.
     - Quickly voice-record a Tamil explanation (short, 10–20 seconds).
   - The engine (Concept2English Thought Organizer) returns on that user’s screen:
     - A **structural English outline**:
       - Introduction sentence template.
       - 2–4 logical points in order.
       - Example closing sentence.
     - **Key engineering vocabulary** relevant to the topic.
     - **Sentence starters** and connectors they can speak out:
       - “The main principle behind this is…”
       - “This is important in engineering because…”
   - Designed for real-time use *during* their speaking turn, not offline translation.
   - Shows Tamil + English side by side initially, with a “Hide Tamil” mode to encourage independence over time.

7. **Avatar-Based Peer Rooms**
   - Option to join sessions using:
     - Pseudonyms instead of real names.
     - Simple avatars (e.g., robot, circuit, bridge icon, cartoon silhouette).
   - No video by default; voice + transcript + avatar only.
   - Purpose:
     - Reduce social anxiety and fear of judgment.
     - Encourage participation from very shy or low-confidence students.
   - College/teacher view:
     - Admin panel can still map pseudonyms to student IDs if needed (for attendance or interventions), but this is not visible in the room itself.
     - **Transparency:** students are told at onboarding that admins can map pseudonyms to IDs, and for what purposes (attendance, safety/interventions only). Anonymity is from *peers*, not from the institution.
   - **Known limit:** a voice is still recognizable to classmates. Offer an optional “text-only participation” fallback (type instead of speak) for very anxious students.

8. **Peer-Appreciation Badges**
   - At the end of every session there is a short **Badge Round** where each participant can award one positive badge to each peer.
   - Badges come from a **fixed catalogue** (no free text, so nothing negative or off-topic can be sent):
     - **Clear Explainer** – the explanation was easy to follow.
     - **Great Questioner** – asked a “why” / “what if” question that made everyone think.
     - **Sharp Summarizer** – short, accurate wrap-up.
     - **Great Example** – used a practical, real-world example.
     - **Terminology Pro** – used technical vocabulary correctly.
     - **Good Listener** – built on what others said.
     - **Brave Attempt** – kept going despite struggling (including after using the Thought Scaffolder).
   - **Anonymous to the recipient:** the recipient sees the badge, topic, and session, never who gave it. Badges are revealed together after everyone submits, not one by one.
   - **Positive-only and non-competitive:** no negative badges, no ratings, no leaderboards, no public comparison. Badge counts are visible only to the student (a private “badge wall”).
   - Guardrails: no self-badging; at most one badge per peer per session; giving badges is optional but nudged (“Give at least one”); badge suggestions are pre-filtered by the role the peer played that session.
   - Purpose: build a supportive community and counter imposter syndrome by showing students that peers notice their effort and progress.

9. **AI Viva Simulator (Private Practice Sandbox)**
   - Solo and private: a student practices before, between, or instead of live circles.
   - An **AI examiner** asks viva-style questions on a chosen subject/unit/topic, drawn from faculty sample viva questions or the topic bank, with adaptive **follow-ups** (“Why?”, “What if the load doubles?”) that mimic real vivas, where memorized answers stop working.
   - Difficulty uses the same Level 1–3 scale as Timed Speaking Prompts.
   - Students answer by voice (speech-to-text) or by typing, against a timer (45–90 seconds).
   - Two modes:
     - **Gentle mode** – “Need Help (Tamil to English)” Scaffolder available; the examiner offers a hint after a long silence.
     - **Exam mode** – no Scaffolder, strict timer; closest to a real viva.
   - Instant private feedback after each answer: Clarity/Structure tags (reusing the feedback engine), a key-points checklist (covered / missed), and a model-answer skeleton.
   - End-of-session **Viva Readiness Summary**: strengths, 2–3 improvements, and a suggestion such as “Ready to try a Speaking Circle on this unit” (a recommendation, never a gate).
   - No shame mechanics: nothing is shared with peers, no comparison scores, and any question can be retried.

*(Note: To satisfy the brief, all nine features above must appear in the prototype’s Key Features section and be wired into user flows.)*


## 5. User Flow

### 5.1 Onboarding

1. **Landing Page**
   - Options: “Student Login”, “Faculty Login”, “Try Demo Session”.
   - Basic explanation of what Syllabus TalkRooms is (1–2 lines).

2. **Student Registration**
   - Inputs:
     - Name.
     - College.
     - Department (e.g., ECE, CSE, Mech, Civil).
     - Year/Semester.
     - Primary medium of school instruction (Tamil / English / Other).
   - Create password or SSO via Google/Microsoft (optional).
   - Consent for:
     - Audio processing for speech-to-text.
     - Anonymized analytics.

3. **Profile Setup**
   - Choose:
     - Display mode: Real Name OR Pseudonym + Avatar (for Avatar-Based Peer Rooms).
   - Select enrolled subjects:
     - E.g., “Engineering Physics”, “Engineering Mechanics”, “Programming for Problem Solving”.
   - Self-assess confidence:
     - “How comfortable are you explaining concepts in English?” (1–5 scale).

### 5.2 Joining / Creating a Guided Speaking Circle

1. **Dashboard (Student)**
   - Shows:
     - Suggested “Today’s TalkRooms” by subject/unit.
     - Upcoming scheduled faculty-backed sessions (if any).
     - Quick match button: “Start a 15-minute Speaking Circle”.
     - **Viva Practice** card: “Practice solo first – AI Viva Simulator” (private).

2. **Topic & Mode Selection**
   - Student chooses:
     - Subject → Unit → Topic cluster (e.g., “Unit 1 – Basic Circuit Elements”).
   - Select:
     - **Mode**:
       - “Public Circle” – auto-match with 3–4 peers.
       - “Private Circle” – share a join code with friends/section.
     - **Identity mode**:
       - Real name OR Avatar (if Avatar-Based Peer Rooms is enabled).

3. **Auto-Matching**
   - System finds 2–3 other active users with:
     - Same subject/unit.
     - Similar language-medium background (optional).
   - Displays “Finding your circle…” loader, then joins them into one room.

### 5.3 Inside a Speaking Circle Session

1. **Room Intro**
   - Bot message + brief voice: explains:
     - Duration (e.g., 15 min).
     - Roles (Explainer, Questioner, Summarizer).
     - Timed prompts rule.
   - Students see each participant:
     - Avatar or name.
     - Department & year (optional).

2. **Role Assignment & Round Setup**
   - System assigns roles for Round 1:
     - Student A – Explainer.
     - Student B – Questioner.
     - Student C – Summarizer.
     - Student D – Participant (optional second questioner).
   - **Smaller rooms:** in a 3-person room there is no fourth role; in a 2-person room the bot facilitator acts as Summarizer.
   - Displays role cards with:
     - Simple explanation.
     - Example starter phrases.

3. **Timed Speaking Prompt Appears**
   - For Explainer:
     - “Explain Ohm’s law and how it is applied in a real circuit design.”
     - Timer: 90 seconds.
   - For Questioner:
     - “After the explanation, ask at least one ‘why’ or ‘what if’ question.”
   - For Summarizer:
     - “Listen and be ready to summarize in 30 seconds.”

4. **Speaking Turn with Speech-to-Text**
   - Explainer presses “Start”.
   - Microphone captures speech.
   - Live transcript appears:
     - On Explainer’s screen and optionally others’.
   - Timer counts down; gentle sound at 20 seconds remaining.

5. **Using the Bilingual Thought Scaffolder Mid-Turn**
   - If Explainer freezes:
     - Click “Need Help (Tamil to English)” button.
   - Mini overlay:
     - Option A: Type 1–2 sentences in Tamil.
     - Option B: Press “Hold to Speak” and say in Tamil.
   - After submit:
     - Typed input: first content streams in within ~3 seconds. Voice input takes ~4–6 seconds (Tamil speech recognition plus a quick confirm/edit step). The Thought Organizer returns:
       - English outline: “First… Next… Finally…”
       - 3–5 relevant English key terms.
       - Sentence starters visible above/beside transcript.
   - Explainer continues speaking in English using these cues.
   - Overlay can be minimized to avoid distraction.
   - Tamil and English are shown side by side at first; a **“Hide Tamil”** toggle (Feature 6) lets the student move to English-only cues as confidence grows.

6. **Questioner & Summarizer Turns**
   - Questioner gets 60 seconds to ask questions and clarify.
   - Summarizer gets 30–60 seconds to summarize.
   - Speech-to-text runs for each speaker; transcripts are appended under their name.

7. **Role Rotation**
   - After each round:
     - Bot rotates roles:
       - Previous Questioner → Explainer.
       - Previous Summarizer → Questioner.
       - Etc.
   - New prompt appears; the process repeats **until every participant has been Explainer once** (3 rounds for a 3-person room, 4 for a 4-person room).
   - Timing check: one round is ~3.5–4 minutes (Explainer 90 s + Questioner 60 s + Summarizer 30–60 s + transitions), so a 3-person room is ~15 minutes including intro and badges; a 4-person room is ~20. Label the quick-match button accordingly.

8. **Session Ending**
   - 2-minute warning message:
     - “Last round – focus on being clear and organized.”
   - At end:
     - Bot thanks participants.
     - Option to “Add them as Practice Partners” (friend system, optional).

9. **Peer-Appreciation Badge Round** (60–90 seconds)
   - Each participant sees their peers (avatar/pseudonym) and picks one positive badge per peer from the catalogue (Feature 8), or skips.
   - Suggested badges are pre-filtered by the role each peer played.
   - Submissions stay hidden until everyone has submitted (or a 90-second timeout); then all badges are revealed together, without giver names.
   - Bot closes: “Everyone gets appreciated today – see your badges on your feedback page.”

### 5.4 Feedback Review

1. **Immediate Post-Session View**
   - Student sees:
     - Total time spoken.
     - Number of turns as Explainer/Questioner/Summarizer.
   - Transcript snippet of their explanations with key words highlighted.
   - Badges received (revealed after all peers submit; giver never shown).

2. **Automated Feedback on Clarity & Structure**
   - Simple dashboard per session:
     - Clarity Score (1–5) with 1–2 bullet comments.
     - Structure Score (1–5) with 1–2 bullet comments.
   - Example:
     - “You used correct key terms (‘stress’, ‘strain’, ‘elastic limit’). Try using shorter sentences; avoid chaining 3 ideas into one long sentence.”
     - “Your explanation had a clear beginning but no closing. Next time, add a final sentence like: ‘So to summarize…’.”

3. **History & Progress**
   - Timeline of past sessions:
     - Subjects and topics practiced.
     - Average clarity/structure scores over time.
     - Private **badge wall** (counts per badge type, no leaderboard).
   - Download/view full transcripts (per user, not group) for self-study.

### 5.5 Faculty Flow (Optional in MVP v1.1+)

- Faculty can:
  - Upload syllabus topic lists and sample viva questions.
  - Schedule class-wide TalkRooms (e.g., “Section A – Mechanics practice 6–7 pm”).
  - View anonymized analytics:
    - Participation rates.
    - Common clarity/structure issues.
    - Badge activity and Viva Practice usage (aggregate only; individual viva sessions and badge givers are never shown).


### 5.6 Viva Practice (Solo) – AI Viva Simulator

1. **Entry**
   - Dashboard “Viva Practice” card, or the post-session suggestion “Practice this topic solo first”, or the fallback when no peers are available to match.

2. **Setup**
   - Subject → Unit → Topic.
   - Difficulty (Level 1–3) and mode (Gentle / Exam).
   - Number of questions (default 5, about 10 minutes).
   - Quick self-rating: “How confident do you feel right now?” (1–5).

3. **Examiner Intro**
   - “This is private. Nobody else, including your peers, can see this session.”
   - Explains the mode (whether the Scaffolder is available) and the timer.

4. **Question Loop**
   - Examiner asks the question (text, with optional spoken voice).
   - Timer starts; student answers by voice or typing; live transcript appears.
   - Gentle mode: “Need Help (Tamil to English)” is available; a hint is offered after a long silence.
   - Exam mode: no Scaffolder; on silence, the examiner moves on.

5. **Follow-Up**
   - At Level 2–3, the examiner asks up to 2 follow-ups based on the student’s actual answer (“Why?”, “What if…?”).

6. **Instant Micro-Feedback**
   - Clarity/Structure tags, key points covered vs. missed, and a model-answer skeleton.
   - Options: “Try this question again” or “Next question”.

7. **Readiness Summary**
   - Strengths, 2–3 improvements, post-session confidence rating.
   - Recommendation: “Start a Speaking Circle on this unit” or “Practice again”.

8. **History**
   - Viva sessions appear in the student’s private history alongside circle sessions; transcripts can be viewed or deleted by the student.


## 6. Technical Approach

### 6.1 Platform & Architecture

- **Frontend**:
  - Web-first (responsive) using **React** or **Next.js**.
  - Mobile-friendly layout (for Android Chrome use in labs/hostels).
  - Possible later native wrappers via React Native or Capacitor for app stores.

- **Backend**:
  - **Node.js + Express** or **NestJS** for REST APIs.
  - Realtime using **WebSockets** (e.g., Socket.IO) for:
    - Room creation/matching.
    - Role assignments.
    - Timer and prompt sync.
    - Real-time transcript updates.

- **Database**:
  - **PostgreSQL** (or MySQL) for:
    - Users, profiles, institutions.
    - Subjects, units, prompts, topics.
    - Sessions and participation logs.
    - Feedback scores.
  - Optional **Redis** for:
    - Session state cache.
    - Real-time matching queues.

- **Hosting / Infra**:
  - Cloud provider: Render, Railway, Vercel + Supabase, or AWS/GCP/Azure.
  - Use secure WebRTC/SFU for voice (see below).

### 6.2 Audio, Speech-to-Text, and Rooms

- **Audio Transport**:
  - Use **WebRTC** for low-latency group audio.
  - For hackathon prototype: can simplify by:
    - Using a third-party voice SDK (e.g., Daily, Agora, Twilio) to abstract WebRTC.
    - Room IDs tied to session IDs in DB.

- **Speech-to-Text**:
  - Options:
    - Cloud STT: Google Cloud Speech-to-Text, Azure Cognitive Services, or AssemblyAI.
    - For hackathon: pick a provider with browser-friendly SDK.
  - Pipeline in session:
    - Client audio stream → STT service → transcript text.
    - Map segments per speaker via WebRTC peer ID.
  - Latency tolerance:
    - Real-time or near-real-time display; if too expensive, show transcripts after each turn instead of live.
  - Filler-word caveat: many speech-to-text engines silently drop fillers (“uh”, “um”) from transcripts, so filler highlighting needs a provider/setting that keeps disfluencies (verbatim mode). Test this early; if unavailable, drop filler highlighting from v1 and rely on pause and sentence-length metrics.

### 6.3 Bilingual Thought Scaffolder (Concept2English Engine Integration)

- **Input Handling**:
  - Text in Tamil: handled as UTF-8 string from client.
  - Audio in Tamil:
    - Short, 10–20 second clips.
    - Use STT configured for **Tamil** recognition.
    - Expect Tamil–English code-switching (“Tanglish”). Test the chosen speech-to-text with mixed speech and let the student correct the transcript before submitting.
    - Confirm/allow user to edit recognized Tamil text quickly if needed.

- **Language Processing**:
  - Use an LLM via prompt engineering (recommended for a Google AI Studio build: the **Gemini API**; alternatives: OpenAI, Azure OpenAI, or a local multilingual model) to:
    - Interpret the Tamil explanation.
    - Identify the underlying engineering concept (optionally, via topic context from session).
    - Produce structured English output:
      - Outline (Intro → Key Points → Conclusion).
      - Technical vocabulary list.
      - Sentence starters.

- **Example Prompt (Backend)**:
  - System prompt to LLM includes:
    - Subject, unit, topic.
    - The original Tamil input, passed verbatim (no separate translation step, so nuance is not lost).
    - Request for:
      - 3–5 bullet outline in English.
      - 5–10 key technical terms.
      - 5–7 sentence starter templates.
  - Response format: JSON with fixed keys (`outline`, `key_terms`, `sentence_starters`, `tamil_gloss`) so the UI can render it and support “Hide Tamil” without parsing prose.

- **Latency Handling**:
  - Target: first content on screen in < 3 seconds for typed input (streamed); voice input adds speech-to-text time (~4–6 seconds total):
    - Use streaming LLM output if supported and display incrementally.
  - Frontend:
    - Show loading state: “Organizing your thoughts…”.
    - Once ready, overlay suggestions near transcript.

### 6.4 Clarity & Structure Feedback Engine

- **Data Source**:
  - Use stored English transcripts for the student’s Explainer and Summarizer turns (Questioner turns are scored on question quality only).

- **Processing Options**:
  - Rule-based + heuristics for MVP:
    - Count sentence length distribution.
    - Count filler words and vague terms.
    - Check for connectors (from a predefined list).
    - Check presence of key topic vocabulary (from a small glossary).
  - LLM-based analysis for richer feedback:
    - Send transcript with topic tag to an LLM.
    - Ask for:
      - 1–5 clarity score.
      - 1–5 structure score.
      - 2–3 bullet suggestions.

- **Storage**:
  - Save feedback per session per user:
    - `session_id`, `user_id`, `clarity_score`, `structure_score`, `feedback_text`.

### 6.5 Matching & Session Logic

- **Matching Algorithm**:
  - Maintain a queue per (subject, unit, maybe language-medium).
  - When a student requests “Start Circle”:
    - Push them into appropriate queue.
    - If >=3 students present, pop 3–4 and create room.
    - Fallback: if only 2 students are present after 30–60 seconds, offer a 2-person room (Explainer + Questioner; the bot facilitator takes the Summarizer role) or “Keep waiting”. Never start a 1-person room; offer the AI Viva Simulator instead.

- **Room State**:
  - Store:
    - Room ID.
    - Participant IDs & roles.
    - Current round number.
    - Current prompt ID.
    - Timer state.
  - Use WebSockets to synchronize across clients:
    - `ROOM_JOINED`, `ROUND_START`, `ROLE_ASSIGN`, `PROMPT_ASSIGN`, `TIMER_TICK`, `ROUND_END`, `BADGE_ROUND_START`, `BADGE_SUBMIT`, `BADGES_REVEAL`.

### 6.6 Avatar-Based Peer Rooms

- **Avatar & Pseudonym System**:
  - Simple table of avatars (SVG/PNG) and random pseudonyms (“CircuitTiger”, “BridgeWave”, etc.).
  - On profile creation:
    - Allow user to pick or randomize.
  - In-room:
    - Show avatar + pseudonym only (unless user chose real name).
  - Admin mapping:
    - Store mapping of `user_id → pseudonym` for analytics and faculty use (not visible to peers).

### 6.7 Security & Privacy

- **User Data**:
  - Store minimal PII (name, email, institution).
  - Encrypt passwords with bcrypt.
- **Audio & Transcripts**:
  - For hackathon MVP:
    - Focus on transcripts logging, not raw audio storage (to reduce complexity).
  - Clearly communicate:
    - What is stored.
    - Who can access it (user, optionally faculty if they opt in).
- **Compliance**:
  - Basic best practices: HTTPS, secure cookie usage, CSRF protection.
  - Many first-year students are 17–18. Before any real pilot, confirm consent requirements with the college’s legal team (e.g., India’s Digital Personal Data Protection Act, 2023 treats under-18s as children and requires verifiable parental consent).
- **Badge & Viva Data**:
  - Badge giver identity is stored only for abuse prevention and is never exposed through any API to peers or faculty.
  - Viva transcripts are private to the student (deletable); faculty dashboards receive aggregate counts only.

### 6.8 Admin / Faculty Tools (Optional Initial Version)

- Simple admin dashboard:
  - Manage subjects/units and prompt banks.
  - View usage analytics (aggregated).
- Import syllabus:
  - Upload CSV of topics, map to subjects/units.

  
### 6.9 Peer-Appreciation Badges

- **Data model**:
  - `badge_types(id, label_en, label_ta, description, role_hint)` – fixed catalogue seeded by admin (Tamil labels to be reviewed by a native speaker).
  - `badge_awards(id, session_id, giver_user_id, recipient_user_id, badge_type_id, created_at)` with `UNIQUE(session_id, giver_user_id, recipient_user_id)`.
- **Anonymity enforcement**:
  - The recipient API returns only `badge_type`, `session/topic`, and `date`; `giver_user_id` is never serialized to clients.
  - In a 2-person room anonymity is only nominal (the recipient can infer the giver); show “from a peer” and note this in the UI.
- **Flow (WebSocket)**:
  - `BADGE_ROUND_START` → each client submits `BADGE_SUBMIT` → server holds awards until all submit or a 90-second timeout → `BADGES_REVEAL` sends each recipient their batch.
- **Anti-abuse**:
  - Only catalogue badges; no free text.
  - Badge round opens only for sessions where the participant had at least one speaking turn.
  - Flag reciprocal-only pairs that give each other badges across many sessions with no other interaction.
- **UI**:
  - Reveal animation on the feedback page; private badge wall on the profile; no leaderboards or cross-student comparisons.
- **Analytics**: aggregate only (see 7.5).

### 6.10 AI Viva Simulator

- **LLM roles** (Gemini API, structured JSON output):
  - *Examiner prompt*: given subject/unit/topic, difficulty, mode, and the conversation so far, return the next question or follow-up.
  - *Evaluator prompt*: given the question, reference key points, and the student’s transcript, return Clarity (1–5), Structure (1–5), key points hit/missed, 2–3 suggestions, and a short model-answer skeleton.
- **Grounding**:
  - Questions come from the faculty question bank where available; each has `reference_key_points`.
  - If no bank exists, the LLM may generate questions, labelled “AI-generated – verify with your faculty”.
  - The evaluator judges *language* clarity and structure, and judges *content* only against the reference key points, so it does not assert technical facts it may get wrong.
- **State**:
  - `viva_sessions(id, user_id, subject, unit, topic, difficulty, mode, started_at, ended_at, confidence_pre, confidence_post)`
  - `viva_turns(id, viva_session_id, seq, question_text, is_followup, answer_transcript, duration_sec, clarity, structure, key_points_hit, feedback_json)`
- **Voice**:
  - Reuse the speech-to-text pipeline from 6.2; examiner voice via the browser Web Speech API (English speech synthesis). No audio is stored.
- **Flow control**:
  - Max 2 follow-ups per question; silence handling differs by mode (Gentle: offer a hint after ~8 seconds; Exam: move on).
  - Examiner tone rules in the prompt: encouraging and neutral, never sarcastic or comparative.
- **Reuse**: the Clarity/Structure scoring and the Thought Scaffolder from 6.3/6.4 are called as shared services, not reimplemented.
- **Latency**: follow-up question target < 3 seconds (streamed).


## 7. Success Metrics

Define metrics to evaluate if Syllabus TalkRooms is actually solving the problem.

### 7.1 Usage & Engagement

- **Active Users**:
  - # of unique students using the platform per week.
  - % of first-year students in a pilot college who try at least 1 session.

- **Session Frequency**:
  - Average # of speaking circles per student per week.
  - Average session duration (target: 10–20 minutes).

- **Feature Utilization**:
  - % of sessions where:
    - Timed Speaking Prompts are used.
    - Role Cards are fully rotated at least once.
    - Bilingual Thought Scaffolder is triggered at least once.
    - Avatar-Based Peer Rooms mode is selected.
    - Peer-Appreciation Badges are given by at least one participant.
  - % of active students who complete at least one AI Viva Simulator session per month.

### 7.2 Learning & Confidence Outcomes

- **Self-Reported Confidence**:
  - Pre/post survey:
    - “How confident are you explaining engineering concepts in English?” (1–5).
  - Target: +1 point average increase after 4–6 weeks of use.

- **Clarity/Structure Trends**:
  - Improvement in average clarity and structure scores over time.
  - Track per-user slope:
    - % of students whose scores improve by at least 1 point after 5+ sessions.

- **Freeze Reduction**:
  - Frequency of “Need Help (Tamil to English)” button usage:
    - Ideally, high in early sessions; decreasing per student over time.

### 7.3 Academic / Faculty Feedback

- **Faculty Observations** (qualitative and simple ratings):
  - Lab instructors rate student clarity in viva (1–5) before vs. after pilot.
  - Subject teachers note:
    - Increase in voluntary class participation (yes/no, approximate %).

- **Correlation with Performance** (longer term):
  - Compare internal viva scores of frequent users vs. non-users (where privacy & ethics allow).

### 7.4 Retention & Virality

- **Repeat Usage**:
  - % of students who complete:
    - At least 3 sessions.
    - At least 5 sessions.
  - Session spacing: are they returning weekly?

- **Organic Growth**:
  - # of new sign-ups from invite/referral links.
  - # of “Practice Partners” connections created in-app.

### 7.5 Badges & Viva Simulator

- **Peer-Appreciation Badges**:
  - % of participants who give at least one badge per session (target ≥ 70%).
  - Average badges received per student per week.
  - Return rate of students who received badges vs. those who did not.
  - Pre/post survey item: “I feel supported by my peers when practicing English” (1–5).
- **AI Viva Simulator**:
  - Viva sessions per student per month; % who do a viva before their first live circle.
  - Change in self-rated confidence (pre vs. post viva session).
  - Clarity/Structure trend across repeated attempts at the same question.
  - Viva → Speaking Circle conversion; share of sessions in Exam mode vs. Gentle mode (expect a shift toward Exam mode over time).


---

This plan gives enough structure for an AI prototyping tool to:

- Scaffold frontend screens (onboarding, dashboard, room, feedback).
- Implement real-time rooms with roles, timers, prompts.
- Integrate speech-to-text and LLM-based scaffolding.
- Persist sessions, transcripts, and feedback.
- Implement the peer-badge round and the solo AI Viva Simulator.

You can trim or prioritize for a 24–48 hour hackathon as:

- **Must-have for demo**: Guided Speaking Circles (with 2 pre-seeded bot peers so the demo works for a single judge), Timed Speaking Prompts, Role Cards, basic Speech-to-Text (browser API or mocked), Bilingual Thought Scaffolder with LLM (Gemini), simple Avatar mode, Peer-Appreciation Badges (fixed catalogue, in-memory is fine), AI Viva Simulator (Gentle mode, 3 questions), and a simple rule-based Clarity/Structure scorecard.
- **Nice-to-have**: LLM-based feedback scoring, history dashboard and badge wall, Viva Exam mode, faculty panel.


## Appendix A – Verification Log

| # | Where | Issue found | Resolution in v2 |
|---|-------|-------------|------------------|
| 1 | Section 4 vs. final trim list | Section 4 says all features are mandatory, but the trim list made feedback scoring “nice-to-have”. | A simple rule-based scorecard is now must-have; LLM feedback stays nice-to-have. |
| 2 | 6.5 matching | A 2-person fallback room breaks the 3-role rotation. | 2-person rooms use Explainer + Questioner with the bot as Summarizer; 1-person rooms are never created (offer Viva Simulator). |
| 3 | 5.3 rotation | “2–3 rounds” means in a 4-person room someone never explains. | Rounds now equal group size, so everyone explains once. |
| 4 | 5.2 / 5.3 timing | “15-minute circle” is unrealistic: one round is ~3.5–4 min. | 3-person ≈ 15 min, 4-person ≈ 20 min; button label should reflect it. |
| 5 | 5.3 / 6.3 latency | “~2 seconds” for Tamil voice → speech-to-text → LLM is optimistic. | Typed: first content < 3 s (streamed); voice: ~4–6 s with a confirm/edit step. |
| 6 | 6.2 STT | Many STT engines drop fillers (“uh”, “um”), so filler highlighting may not work. | Flagged as an early test; fallback is to drop filler highlighting in v1. |
| 7 | 6.3 STT | Students code-switch Tamil/English (“Tanglish”); single-language STT struggles. | Added test requirement and editable transcript. |
| 8 | 6.3 LLM | Prompt said “translated if needed” (lossy) and named only non-Google APIs. | Pass Tamil verbatim; Gemini API recommended for AI Studio; fixed JSON output schema. |
| 9 | Feature 4 vs. 5.4 | Transcripts “visible to group” vs. “per user, not group”. | Live transcript visible in-room; afterwards only your own. |
| 10 | Feature 7 / 6.6 / 6.7 | “Anonymous” rooms but admins can map pseudonyms; voices are recognizable. | Added transparency at onboarding and a text-only fallback; documented that anonymity is from peers, not the institution. |
| 11 | 6.4 | Feedback only used Explainer turns. | Now covers Summarizer turns; Questioner turns scored on question quality. |
| 12 | 6.7 | No mention of minors; many first-years are 17–18. | Added a consent check (DPDP Act 2023) before any real pilot. |
| 13 | Feature 6 vs. 5.3 | “Hide Tamil” existed in the feature but not in the flow. | Added to the mid-turn step. |
| 14 | Section 2 | “Concept2English Studio / Thought Organizer” is used but never defined. | Left as an internal name for the Gemini-powered Scaffolder; confirm this is what you intend. |
| 15 | 6.1 | Postgres + Redis + Socket.IO + WebRTC is heavy for a 24–48 h build. | Demo scope now uses bot peers, browser speech APIs, and in-memory state. |

### Decisions for you to confirm

- **Viva as a gate?** I made the AI Viva Simulator a *recommendation* before joining a circle, not a requirement, so it cannot block participation.
- **Badge anonymity in small groups:** in 3–4 person rooms a recipient can sometimes guess the giver. Positive-only badges and batched reveals limit the harm; a 2-person room is only nominally anonymous.
- **Tamil badge labels:** the catalogue has a `label_ta` field; the Tamil wording should be reviewed by a native speaker before the demo.
