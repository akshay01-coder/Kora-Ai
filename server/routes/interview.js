import express from 'express';
import multer from 'multer';
import pdfParse from 'pdf-parse';
import { requireAuth } from '../middleware/authMiddleware.js';
import { generateAIJSON, hashQuestion } from '../services/aiService.js';
import User from '../models/User.js';
import Attempt from '../models/Attempt.js';

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf')) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF resumes are accepted.'));
    }
  },
});

async function parseResumeTextWithAI(rawText, user) {
  const prompt = `Analyze this candidate resume text and extract structured technical details as strict JSON.
Candidate Metadata: Name=${user.fullName}, Course=${user.course}, Branch=${user.branch}, Grad=${user.graduationYear}.

RESUME TEXT:
"""
${rawText.slice(0, 12000)}
"""

Return strictly valid JSON:
{
  "candidateName": "string",
  "summary": "2-sentence technical profile summary",
  "skills": {
    "languages": ["..."],
    "frameworks": ["..."],
    "databasesAndCloud": ["..."],
    "coreSubjects": ["..."]
  },
  "projects": [
    {
      "name": "string",
      "techStack": ["..."],
      "problemSolved": "string",
      "architectureAndFeatures": "string"
    }
  ],
  "internshipsOrExperience": [
    {
      "role": "string",
      "organization": "string",
      "duration": "string",
      "highlights": ["..."]
    }
  ],
  "education": "string",
  "suggestedCrossQuestions": [
    "Deep architectural or technical cross-question referencing their actual project/stack"
  ]
}`;

  const { data } = await generateAIJSON(prompt, {
    systemPrompt: 'You are a senior technical recruiter parsing a candidate PDF resume. Output strictly valid JSON.',
    temperature: 0.3,
    timeoutMs: 25000,
  });

  return data;
}

router.post('/parse-resume', requireAuth, upload.single('resume'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Please upload a PDF file.' });
    }

    const pdfData = await pdfParse(req.file.buffer);
    const rawText = (pdfData.text || '').trim();
    if (rawText.length < 30) {
      return res.status(400).json({ error: 'Could not extract readable text from this PDF. Please upload a text-based PDF resume.' });
    }

    const parsed = await parseResumeTextWithAI(rawText, req.user);

    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      {
        latestResume: {
          fileName: req.file.originalname,
          rawText,
          parsed,
          uploadedAt: new Date(),
        },
      },
      { new: true }
    ).select('-passwordHash');

    return res.json({
      success: true,
      latestResume: updatedUser.latestResume,
    });
  } catch (err) {
    console.error('parse-resume error:', err);
    return res.status(500).json({ error: err.message || 'Failed to parse resume.' });
  }
});

// Generates a realistic tailored resume via AI if the user opts to generate one from their academic profile
router.post('/generate-profile-resume', requireAuth, async (req, res) => {
  try {
    const prompt = `Generate a realistic, detailed college placement resume profile in JSON for:
Name: ${req.user.fullName}
Course: ${req.user.course}
Branch: ${req.user.branch}
Graduation Year: ${req.user.graduationYear}
Include 2 realistic technical projects, 1 internship, categorized skills, and 4 suggested deep cross-questions.
Return strictly valid JSON with keys: candidateName, summary, skills { languages, frameworks, databasesAndCloud, coreSubjects }, projects [{ name, techStack, problemSolved, architectureAndFeatures }], internshipsOrExperience [{ role, organization, duration, highlights }], education, suggestedCrossQuestions.`;

    const { data } = await generateAIJSON(prompt, {
      temperature: 0.7,
      timeoutMs: 22000,
    });

    const rawText = `${data.candidateName} - ${data.summary}\nProjects: ${(data.projects || [])
      .map((p) => `${p.name} (${(p.techStack || []).join(', ')}): ${p.architectureAndFeatures}`)
      .join('\n')}`;

    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      {
        latestResume: {
          fileName: `${req.user.fullName.replace(/\s+/g, '_')}_Profile.pdf`,
          rawText,
          parsed: data,
          uploadedAt: new Date(),
        },
      },
      { new: true }
    ).select('-passwordHash');

    return res.json({
      success: true,
      latestResume: updatedUser.latestResume,
    });
  } catch (err) {
    console.error('generate-profile-resume error:', err);
    return res.status(500).json({ error: 'Failed to synthesize profile resume.' });
  }
});

router.post('/turn', requireAuth, async (req, res) => {
  try {
    const {
      conversationHistory = [],
      userMessage = '',
      wasInterrupted = false,
      elapsedSeconds = 0,
      targetDurationMinutes = 20,
      activeChallenge = null,
    } = req.body;

    const user = await User.findById(req.user._id);
    const pastAttempts = await Attempt.find({ userId: user._id })
      .sort({ createdAt: -1 })
      .limit(4)
      .select('interviewTranscript mode createdAt');

    const pastTopics = [];
    for (const att of pastAttempts) {
      for (const turn of (att.interviewTranscript || []).slice(0, 8)) {
        if (turn.role === 'kora' && turn.text) {
          pastTopics.push(turn.text.slice(0, 90));
        }
      }
    }

    const seenInterviewHashes = (user.seenQuestionHashes || []).filter((h) => h.startsWith('interview:'));
    const resumeSummary = user.latestResume?.parsed
      ? JSON.stringify(user.latestResume.parsed)
      : `No PDF uploaded yet. Candidate is ${user.fullName}, ${user.course} in ${user.branch}, graduating ${user.graduationYear}.`;

    const isOpening = conversationHistory.length === 0 && !userMessage.trim();
    const turnCount = conversationHistory.filter((t) => t.role === 'candidate').length;
    const progressRatio = elapsedSeconds / Math.max(targetDurationMinutes * 60, 60);

    const historyText = conversationHistory
      .slice(-12)
      .map((t) => `${t.role === 'kora' ? 'Kora' : 'Candidate'}: ${t.text}${t.codeSnapshot ? `\n[Code submitted (${t.language})]:\n${t.codeSnapshot.slice(0, 1200)}` : ''}`)
      .join('\n');

    const prompt = `You are Kora, a realistic, warm yet rigorous human technical interviewer conducting a live voice-only placement interview.

CANDIDATE PROFILE & RESUME:
${resumeSummary.slice(0, 4500)}

SESSION CONTEXT:
- Elapsed time: ${Math.floor(elapsedSeconds)}s of ~${targetDurationMinutes} minutes
- Candidate turns so far: ${turnCount}
- Opening turn?: ${isOpening}
- Did candidate interrupt/barge-in while Kora was speaking?: ${wasInterrupted}
- Active coding/SQL challenge currently open?: ${activeChallenge ? `${activeChallenge.type.toUpperCase()} - ${activeChallenge.title}` : 'None'}

ANTI-REPETITION EXCLUSION LIST (NEVER ask these exact opening angles or questions again):
${[...seenInterviewHashes.slice(-25), ...pastTopics.slice(-15)].join(' | ') || 'None'}

CONVERSATION SO FAR:
${historyText || '(Interview just started)'}

CANDIDATE LATEST SPOKEN INPUT:
${userMessage || '(Session started — greet the candidate naturally and begin with a fresh, specific opening question based on their resume/projects or background.)'}

INTERVIEWER BEHAVIOR RULES:
1. Speak like a real human senior engineer: warm, crisp, natural spoken cadence. Keep "replyText" to 2 or 3 complete, well-punctuated sentences (under ~55 words unless explaining a coding prompt). NEVER use markdown, bullet points, asterisks, code blocks, or em-dashes, and ALWAYS finish every sentence cleanly with a period or question mark.
2. If the candidate interrupted ("wasInterrupted": true), acknowledge naturally ("Sure, go ahead — ..." or directly answer what they said) and continue smoothly.
3. PERSISTENT CROSS-QUESTIONING: Evaluate the candidate's last answer honestly. If it was vague, memorized, buzzword-heavy, or skipped "why" / trade-offs / edge cases, DO NOT move on! Ask a pointed follow-up cross-question specifically drilling into that gap until satisfied.
4. ADAPTIVE FLOW: Cover resume projects (architecture, trade-offs, scaling, failures), CS fundamentals (OS/DBMS/Networks/System Design), and when appropriate (typically after 2-4 turns or if they haven't had a coding/SQL challenge yet), pose a fresh **DSA coding** OR **SQL query** challenge by setting "codingChallenge" in JSON!
   - If posing an SQL challenge, design it for our live SQLite tables:
     * \`Employees(emp_id, name, dept_id, salary, manager_id, hire_date)\`
     * \`Departments(dept_id, dept_name, location)\`
     * \`Users(user_id, username, email, country, signup_date)\`
     * \`Orders(order_id, user_id, amount, status, created_at)\`
   - If posing a DSA challenge, provide a fresh algorithmic problem (NEVER Two Sum) with stdin/stdout starterCode for Python/C++/Java.
   - Only emit a new "codingChallenge" if "activeChallenge" is currently None AND you are introducing a coding/SQL task right now.
5. Set "shouldEndInterview": true ONLY if the candidate explicitly asks to wrap up or progressRatio >= 0.95 and you've completed a natural closing.

Return strictly valid JSON:
{
  "replyText": "Spoken conversational response only (no markdown).",
  "phase": "warmup | resume_deep_dive | cs_architecture | live_coding | sql_challenge | wrap_up",
  "satisfactionLevel": "probing | satisfied | wrapping_up",
  "shouldEndInterview": false,
  "newTopicTag": "short 3-5 word tag of the angle/question just asked",
  "codingChallenge": null OR {
    "type": "dsa" | "sql",
    "title": "string",
    "prompt": "Concise problem description for the terminal header",
    "language": "python" | "sql",
    "starterCode": "string"
  }
}`;

    const { data, provider } = await generateAIJSON(prompt, {
      systemPrompt:
        'You are Kora, a realistic senior software engineer interviewing a candidate verbally. Output strictly valid JSON.',
      temperature: 0.85,
      timeoutMs: 25000,
    });

    if (data?.newTopicTag) {
      await User.findByIdAndUpdate(req.user._id, {
        $push: {
          seenQuestionHashes: {
            $each: [`interview:${data.newTopicTag}`],
            $slice: -350,
          },
        },
      });
    }

    return res.json({
      replyText: data.replyText || 'Could you walk me through the architecture of the project you are most proud of?',
      phase: data.phase || 'resume_deep_dive',
      satisfactionLevel: data.satisfactionLevel || 'probing',
      shouldEndInterview: Boolean(data.shouldEndInterview),
      codingChallenge: data.codingChallenge || null,
      provider,
    });
  } catch (err) {
    console.error('interview turn error:', err);
    return res.status(500).json({ error: err.message || 'Interview turn failed.' });
  }
});

router.post('/review-code', requireAuth, async (req, res) => {
  try {
    const {
      challenge = {},
      language = 'python',
      code = '',
      executionOutput = '',
      executionError = '',
      conversationHistory = [],
    } = req.body;

    const recentDialogue = conversationHistory
      .slice(-6)
      .map((t) => `${t.role === 'kora' ? 'Kora' : 'Candidate'}: ${t.text}`)
      .join('\n');

    const prompt = `You are Kora, the live technical interviewer watching the candidate write and execute ${language.toUpperCase()} code in the shared terminal.

CHALLENGE:
Title: ${challenge.title || 'Live Coding / SQL Task'}
Prompt: ${challenge.prompt || 'Solve the posed problem'}

CANDIDATE CODE / QUERY (${language}):
\`\`\`${language}
${code}
\`\`\`

EXECUTION OUTPUT:
${executionOutput || '(none)'}

EXECUTION ERROR / STDERR:
${executionError || '(none)'}

RECENT DIALOGUE:
${recentDialogue}

TASK:
Review their code and execution result just like a real human interviewer:
1. If there is a syntax error, runtime error, missing SQL JOIN/GROUP BY/HAVING clause, or wrong output, point out the specific bug naturally in plain spoken English.
2. If it ran cleanly, evaluate correctness, edge cases (nulls, duplicates, empty input), and time/space complexity (or query index efficiency for SQL), and ask one sharp follow-up question.
3. Keep "replyText" concise (2–4 spoken sentences) with NO markdown, NO code fences, and NO bullet points.

Return strictly valid JSON:
{
  "replyText": "Spoken review and follow-up question.",
  "isSolutionAcceptable": true | false,
  "technicalNotes": "Short 1-line summary for scorecard logging"
}`;

    const { data, provider } = await generateAIJSON(prompt, {
      systemPrompt: 'You are Kora reviewing live candidate code during an interview. Output strictly valid JSON.',
      temperature: 0.6,
      timeoutMs: 22000,
    });

    return res.json({
      replyText: data.replyText || 'I see your implementation. Walk me through the time complexity and any edge cases you considered.',
      isSolutionAcceptable: Boolean(data.isSolutionAcceptable),
      technicalNotes: data.technicalNotes || '',
      provider,
    });
  } catch (err) {
    console.error('review-code error:', err);
    return res.status(500).json({ error: err.message || 'Code review failed.' });
  }
});

export default router;



