import express from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = express.Router();

const JUDGE0_URL = 'https://ce.judge0.com/submissions?base64_encoded=false&wait=true';
const PISTON_EXECUTE_URL = 'https://emkc.org/api/v2/piston/execute';

const JUDGE0_LANGS = {
  python: { id: 100, name: 'Python (3.12.5)' },
  cpp: { id: 105, name: 'C++ (GCC 14.1.0)' },
  java: { id: 91, name: 'Java (JDK 17.0.6)' },
};

const PISTON_RUNTIMES = {
  python: { language: 'python', version: '3.10.0', filename: 'main.py' },
  cpp: { language: 'c++', version: '10.2.0', filename: 'main.cpp' },
  java: { language: 'java', version: '15.0.2', filename: 'Main.java' },
};

async function runWithJudge0({ language, code, stdin = '' }) {
  const lang = JUDGE0_LANGS[language] || JUDGE0_LANGS.python;
  const start = Date.now();

  const res = await fetch(JUDGE0_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      source_code: code,
      language_id: lang.id,
      stdin: String(stdin ?? ''),
    }),
    signal: AbortSignal.timeout(20000),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Judge0 CE error (${res.status}): ${text}`);
  }

  const data = await res.json();
  const elapsedMs = data.time ? Math.round(Number(data.time) * 1000) : Date.now() - start;
  const statusId = data.status?.id ?? 3;
  const compileError = data.compile_output || '';
  const stderr = compileError || data.stderr || (statusId > 3 && statusId !== 3 ? data.status?.description : '') || '';
  const exitCode = statusId === 3 ? 0 : statusId;

  return {
    stdout: data.stdout || '',
    stderr,
    exitCode,
    compileError,
    runtimeMs: elapsedMs,
    language: lang.name,
  };
}

async function runWithPiston({ language, code, stdin = '' }) {
  const runtime = PISTON_RUNTIMES[language] || PISTON_RUNTIMES.python;
  const start = Date.now();

  const res = await fetch(PISTON_EXECUTE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      language: runtime.language,
      version: runtime.version,
      files: [{ name: runtime.filename, content: code }],
      stdin: String(stdin ?? ''),
      run_timeout: 5000,
    }),
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Piston API error (${res.status}): ${text}`);
  }

  const data = await res.json();
  const compileStderr = data.compile?.stderr || '';
  const compileCode = data.compile?.code ?? 0;

  return {
    stdout: data.run?.stdout || '',
    stderr: compileStderr || data.run?.stderr || '',
    exitCode: compileCode !== 0 ? compileCode : (data.run?.code ?? 0),
    compileError: compileCode !== 0 ? compileStderr : '',
    runtimeMs: Date.now() - start,
    language: runtime.language,
  };
}

async function executeCodeSandbox(params) {
  try {
    return await runWithJudge0(params);
  } catch (judgeErr) {
    try {
      return await runWithPiston(params);
    } catch {
      throw judgeErr;
    }
  }
}

function normalizeOut(s) {
  return String(s || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trim();
}

router.post('/execute', requireAuth, async (req, res) => {
  try {
    const { language = 'python', code = '', stdin = '', testCases = [] } = req.body;

    if (!['python', 'cpp', 'java'].includes(language)) {
      return res.status(400).json({ error: 'Unsupported language. Choose python, cpp, or java.' });
    }
    if (!code.trim()) {
      return res.status(400).json({ error: 'Code cannot be empty.' });
    }

    if (Array.isArray(testCases) && testCases.length > 0) {
      const results = [];
      let passedCount = 0;

      for (let i = 0; i < testCases.length; i++) {
        const tc = testCases[i];
        const exec = await executeCodeSandbox({
          language,
          code,
          stdin: tc.stdin ?? '',
        });

        const actual = normalizeOut(exec.stdout);
        const expected = normalizeOut(tc.expectedOutput);
        const passed = !exec.compileError && exec.exitCode === 0 && actual === expected;
        if (passed) passedCount++;

        results.push({
          index: i + 1,
          isHidden: Boolean(tc.isHidden),
          stdin: tc.isHidden ? '(hidden)' : tc.stdin,
          expectedOutput: tc.isHidden ? '(hidden)' : expected,
          actualOutput: exec.stdout,
          stderr: exec.stderr,
          runtimeMs: exec.runtimeMs,
          passed,
        });

        if (exec.compileError) break;
      }

      return res.json({
        mode: 'testcases',
        passedCount,
        totalCount: testCases.length,
        allPassed: passedCount === testCases.length,
        results,
        stdout: results[0]?.actualOutput || '',
        stderr: results[0]?.stderr || '',
      });
    }

    const exec = await executeCodeSandbox({ language, code, stdin });
    return res.json({
      mode: 'single',
      ...exec,
    });
  } catch (err) {
    console.error('code execute error:', err);
    return res.status(500).json({ error: err.message || 'Code execution failed.' });
  }
});

export default router;
