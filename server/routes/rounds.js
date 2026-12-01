import express from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import { generateAIJSON, hashQuestion } from '../services/aiService.js';
import User from '../models/User.js';

const router = express.Router();

const APTITUDE_TOPICS = [
  'Time, Speed & Distance',
  'Percentages & Profit/Loss',
  'Permutations, Combinations & Probability',
  'Time & Work / Pipes & Cisterns',
  'Ratios, Mixtures & Allegations',
  'Number System & Modular Arithmetic',
  'Logical Syllogisms & Seating Arrangement',
  'Data Interpretation & Averages',
  'Compound Interest & Growth',
  'Blood Relations & Clocks/Calendars',
];

const CS_CORE_TOPICS = [
  'OS: Process Scheduling, Deadlocks & Semaphores',
  'OS: Virtual Memory, Paging & Thrashing',
  'DBMS: Normalization (1NF-BCNF) & Functional Dependencies',
  'DBMS: ACID, Concurrency Control & Indexing (B+ Trees)',
  'Computer Networks: TCP/UDP, Congestion Control & HTTP/TLS',
  'Computer Networks: IP Subnetting, Routing & DNS/ARP',
  'OOPS: Polymorphism, Virtual Tables & SOLID Principles',
  'Data Structures & Complexity: Trees, Graphs, Heaps & Hashing',
];

async function generateMcqBatch({ roundType, difficulty, count, excludedTopics, seedOffset }) {
  const topicPool = roundType === 'aptitude' ? APTITUDE_TOPICS : CS_CORE_TOPICS;
  const rotatedTopics = [
    ...topicPool.slice(seedOffset % topicPool.length),
    ...topicPool.slice(0, seedOffset % topicPool.length),
  ];

  const domainLabel =
    roundType === 'aptitude'
      ? 'Quantitative Aptitude & Logical Reasoning for campus software placements'
      : 'Computer Science Core (Operating Systems, DBMS, Computer Networks, Object-Oriented Programming, and Data Structures)';

  const prompt = `Generate exactly ${count} unique, fresh, high-quality multiple-choice questions for ${domainLabel} at ${difficulty} difficulty.
Randomization seed: ${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${seedOffset}.
Focus across these topics in rotation: ${rotatedTopics.join(', ')}.

CRITICAL ANTI-REPETITION RULE:
Do NOT repeat or closely paraphrase any of these previously seen question fingerprints/topics:
${excludedTopics.length ? excludedTopics.slice(-60).join(' | ') : 'None yet'}

Requirements:
- Exactly ${count} questions in the "questions" array.
- Each question must have 4 plausible, unambiguous options (strings, no "A." prefix).
- "correctIndex" must be an integer 0, 1, 2, or 3.
- Include a concise 1-2 sentence "explanation" and a short "topic" label.
- Vary numbers, scenarios, and edge cases so every question feels freshly authored.

Return strictly valid JSON in this exact shape:
{
  "questions": [
    {
      "topic": "string",
      "question": "string",
      "options": ["string", "string", "string", "string"],
      "correctIndex": 0,
      "explanation": "string"
    }
  ]
}`;

  const { data, provider } = await generateAIJSON(prompt, {
    systemPrompt: 'You are an expert technical assessment author. Return only valid JSON matching the requested schema.',
    temperature: 0.9,
    timeoutMs: 30000,
  });

  const list = Array.isArray(data?.questions) ? data.questions : [];
  return { list, provider };
}

router.post('/generate-mcq', requireAuth, async (req, res) => {
  try {
    const { roundType = 'aptitude', difficulty = 'Medium', count = 10 } = req.body;
    const requestedCount = Math.min(Math.max(Number(count) || 10, 1), 50);

    const user = await User.findById(req.user._id);
    const seenList = user?.seenQuestionHashes || [];

    // Split into parallel batches of max 15 questions so even 50-question drives succeed quickly without token truncation
    const batchSizes = [];
    let remaining = requestedCount;
    while (remaining > 0) {
      const size = Math.min(remaining, 15);
      batchSizes.push(size);
      remaining -= size;
    }

    const batchResults = await Promise.all(
      batchSizes.map((size, idx) =>
        generateMcqBatch({
          roundType,
          difficulty,
          count: size,
          excludedTopics: seenList,
          seedOffset: idx * 3 + Math.floor(Math.random() * 7),
        })
      )
    );

    const combined = [];
    const seenInSession = new Set();
    let providerUsed = '';

    for (const batch of batchResults) {
      providerUsed = batch.provider;
      for (const q of batch.list) {
        if (!q?.question || !Array.isArray(q.options) || q.options.length < 4) continue;
        const normalizedKey = q.question.trim().toLowerCase().slice(0, 80);
        if (seenInSession.has(normalizedKey)) continue;
        seenInSession.add(normalizedKey);
        combined.push({
          id: hashQuestion(q.question + Math.random()),
          topic: q.topic || (roundType === 'aptitude' ? 'Aptitude' : 'CS Core'),
          question: q.question.trim(),
          options: q.options.slice(0, 4).map(String),
          correctIndex: Math.min(Math.max(Number(q.correctIndex) || 0, 0), 3),
          explanation: q.explanation || '',
        });
      }
    }

    const finalQuestions = combined.slice(0, requestedCount);

    // Record question fingerprints in MongoDB to prevent future repeats
    const newHashes = finalQuestions.map(
      (q) => `${roundType}:${q.topic}:${q.question.slice(0, 64).replace(/\s+/g, ' ')}`
    );
    await User.findByIdAndUpdate(req.user._id, {
      $push: {
        seenQuestionHashes: {
          $each: newHashes,
          $slice: -350,
        },
      },
    });

    return res.json({
      roundType,
      difficulty,
      count: finalQuestions.length,
      provider: providerUsed,
      questions: finalQuestions,
    });
  } catch (err) {
    console.error('generate-mcq error:', err);
    return res.status(500).json({ error: err.message || 'Failed to generate MCQ questions.' });
  }
});

router.post('/generate-dsa', requireAuth, async (req, res) => {
  try {
    const { difficulty = 'Medium', count = 1 } = req.body;
    const requestedCount = Math.min(Math.max(Number(count) || 1, 1), 3);

    const user = await User.findById(req.user._id);
    const seenList = (user?.seenQuestionHashes || []).filter((s) => s.startsWith('dsa:'));

    const dsaPatterns = [
      'Sliding Window & Deque',
      'Binary Search on Answer',
      'Monotonic Stack',
      'Graph BFS / Topological Sort / Dijkstra',
      'Dynamic Programming on Grids or Subsequences',
      'Intervals & Greedy Scheduling',
      'Trees / Lowest Common Ancestor / Diameter',
      'Union-Find (Disjoint Set) / Connected Components',
      'Prefix Sums & Difference Arrays',
      'Heap / Priority Queue Top-K Scheduling',
    ];
    const pickedPattern = dsaPatterns[Math.floor(Math.random() * dsaPatterns.length)];

    const prompt = `Generate exactly ${requestedCount} completely fresh, original DSA coding problem(s) at ${difficulty} difficulty for a software engineering placement test.
Randomization seed: ${Date.now()}-${Math.random().toString(36).slice(2, 8)}.
Suggested algorithmic pattern focus: ${pickedPattern} (pick distinct patterns if generating > 1 problem).

CRITICAL ANTI-REPETITION RULE:
NEVER generate "Two Sum", "Valid Parentheses", "Reverse Linked List", or any problem matching these previously seen DSA titles:
${seenList.length ? seenList.slice(-40).join(' | ') : 'None yet'}

IMPORTANT EXECUTION CONTRACT (for Piston sandbox execution):
For each problem, ALL 3 starterCode templates (python, cpp, java) MUST be complete runnable stdin->stdout programs OR include clear stdin parsing in main() so the candidate can click "Run Code" immediately and pass/test against stdin test cases!
Specifically:
- In Python: read from \`sys.stdin.read().split()\` or \`input()\`, call \`solve(...)\`, and print the result cleanly.
- In C++: include \`<bits/stdc++.h>\` (or standard headers \`<iostream>\`, \`<vector>\`, \`<string>\`, \`<algorithm>\`, \`<unordered_map>\`, \`<queue>\`), parse \`cin\` in \`main()\`, call \`solve(...)\`, and print the result.
- In Java: \`public class Main\` with \`public static void main(String[] args)\` using \`Scanner\`, calling \`solve(...)\` and printing the result.
- Keep the \`solve(...)\` body unimplemented (returning a dummy value or \`pass\`) so the candidate actually solves it, while the \`main\` I/O parsing is already wired cleanly!
- Make sure the \`testCases\` have exact \`stdin\` strings and exact \`expectedOutput\` strings that match standard output formatting (space-separated or single line, trimmed).
- Also ensure \`examples\` match \`testCases[0]\` and \`testCases[1]\`.

Return strictly valid JSON:
{
  "problems": [
    {
      "title": "string",
      "difficulty": "${difficulty}",
      "topic": "string",
      "description": "Clear multi-paragraph problem statement describing input/output format clearly.",
      "constraints": ["1 <= n <= 10^5", "..."],
      "expectedComplexity": "O(n log n) time, O(n) space",
      "examples": [
        { "input": "string", "output": "string", "explanation": "string" }
      ],
      "starterCode": {
        "python": "string",
        "cpp": "string",
        "java": "string"
      },
      "testCases": [
        { "stdin": "string", "expectedOutput": "string", "isHidden": false },
        { "stdin": "string", "expectedOutput": "string", "isHidden": false },
        { "stdin": "string", "expectedOutput": "string", "isHidden": true }
      ]
    }
  ]
}`;

    const { data, provider } = await generateAIJSON(prompt, {
      systemPrompt:
        'You are a senior competitive programming problem setter. Ensure stdin/expectedOutput testCases are 100% mathematically accurate and deterministic. Output only valid JSON.',
      temperature: 0.85,
      timeoutMs: 35000,
    });

    const problems = (Array.isArray(data?.problems) ? data.problems : []).slice(0, requestedCount).map((p) => ({
      id: hashQuestion(p.title + Date.now()),
      title: p.title,
      difficulty: p.difficulty || difficulty,
      topic: p.topic || pickedPattern,
      description: p.description,
      constraints: Array.isArray(p.constraints) ? p.constraints : [],
      expectedComplexity: p.expectedComplexity || 'Optimal polynomial time',
      examples: Array.isArray(p.examples) ? p.examples : [],
      starterCode: {
        python: p.starterCode?.python || '',
        cpp: p.starterCode?.cpp || '',
        java: p.starterCode?.java || '',
      },
      testCases: Array.isArray(p.testCases) ? p.testCases : [],
    }));

    if (!problems.length) {
      throw new Error('AI failed to return valid DSA problems.');
    }

    const newHashes = problems.map((p) => `dsa:${p.title}`);
    await User.findByIdAndUpdate(req.user._id, {
      $push: {
        seenQuestionHashes: {
          $each: newHashes,
          $slice: -350,
        },
      },
    });

    return res.json({
      difficulty,
      count: problems.length,
      provider,
      problems,
    });
  } catch (err) {
    console.error('generate-dsa error:', err);
    return res.status(500).json({ error: err.message || 'Failed to generate DSA problems.' });
  }
});

export default router;
