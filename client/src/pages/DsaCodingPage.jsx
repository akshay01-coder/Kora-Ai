import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2, Play, SkipForward, XCircle } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { apiFetch } from '../utils/api';
import { advanceDriveOrFinish, getActiveDrive, saveActiveDrive } from '../utils/driveFlow';

const LANG_LABELS = {
  python: 'Python',
  cpp: 'C++',
  java: 'Java',
};

export default function DsaCodingPage() {
  const navigate = useNavigate();
  const [drive, setDrive] = useState(() => getActiveDrive());
  const currentConfig = drive?.roundsConfig?.[drive.currentRoundIndex];

  const [stage, setStage] = useState('entry'); // 'entry' | 'loading' | 'ide' | 'submitting'
  const [difficulty, setDifficulty] = useState(currentConfig?.difficulty || 'Medium');
  const [problemCount, setProblemCount] = useState(currentConfig?.count || 1);
  const [problems, setProblems] = useState([]);
  const [activeProblemIdx, setActiveProblemIdx] = useState(0);

  // Per problem code state: { [problemIdx]: { python: '', cpp: '', java: '' } }
  const [codeMap, setCodeMap] = useState({});
  const [language, setLanguage] = useState('python');
  const [problemScores, setProblemScores] = useState({}); // { [problemIdx]: 0..100 }
  const [consoleState, setConsoleState] = useState({
    running: false,
    output: 'Run your code to see output',
    error: '',
    testResults: null,
  });
  const [mobileTab, setMobileTab] = useState('problem'); // 'problem' | 'editor'
  const [error, setError] = useState('');

  useEffect(() => {
    if (!drive || !currentConfig || currentConfig.roundKey !== 'dsa') {
      navigate('/drive', { replace: true });
    }
  }, [drive, currentConfig, navigate]);

  if (!drive || !currentConfig) return null;

  const activeProblem = problems[activeProblemIdx];
  const currentCode = codeMap[activeProblemIdx]?.[language] ?? '';

  const updateCode = (val) => {
    setCodeMap((prev) => ({
      ...prev,
      [activeProblemIdx]: {
        ...(prev[activeProblemIdx] || {}),
        [language]: val,
      },
    }));
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const start = e.target.selectionStart;
      const end = e.target.selectionEnd;
      const nextVal = currentCode.substring(0, start) + '    ' + currentCode.substring(end);
      updateCode(nextVal);
      requestAnimationFrame(() => {
        e.target.selectionStart = e.target.selectionEnd = start + 4;
      });
    }
  };

  const startDsaRound = async () => {
    setError('');
    setStage('loading');
    try {
      const data = await apiFetch('/rounds/generate-dsa', {
        method: 'POST',
        body: JSON.stringify({
          difficulty,
          count: problemCount,
        }),
      });
      const list = data.problems || [];
      if (!list.length) throw new Error('No DSA problems returned.');

      const initialCodeMap = {};
      list.forEach((p, idx) => {
        initialCodeMap[idx] = {
          python: p.starterCode?.python || '',
          cpp: p.starterCode?.cpp || '',
          java: p.starterCode?.java || '',
        };
      });
      setProblems(list);
      setCodeMap(initialCodeMap);
      setActiveProblemIdx(0);
      setStage('ide');
    } catch (err) {
      setError(err.message);
      setStage('entry');
    }
  };

  const skipDsaRound = async () => {
    const updatedConfig = drive.roundsConfig.map((r, i) =>
      i === drive.currentRoundIndex ? { ...r, skipped: true } : r
    );
    const updatedDrive = { ...drive, roundsConfig: updatedConfig };
    saveActiveDrive(updatedDrive);
    setDrive(updatedDrive);

    const nextIdx = updatedConfig.findIndex((r, i) => i > drive.currentRoundIndex && !r.skipped);
    if (nextIdx !== -1) {
      saveActiveDrive({ ...updatedDrive, currentRoundIndex: nextIdx });
      navigate('/interview?mode=drive', { replace: true });
    } else if ((updatedDrive.completedRounds || []).length > 0) {
      setStage('submitting');
      await advanceDriveOrFinish(
        updatedDrive,
        {
          roundName: currentConfig.roundName,
          roundKey: 'dsa',
          difficulty,
          totalQuestions: 0,
          attempted: 0,
          skipped: true,
          score: null,
        },
        navigate
      );
    } else {
      navigate('/drive', { replace: true });
    }
  };

  const runCode = async (withAllTests = true) => {
    if (!activeProblem) return;
    setConsoleState({
      running: true,
      output: 'Executing in live sandbox...',
      error: '',
      testResults: null,
    });

    try {
      const testCases = withAllTests
        ? activeProblem.testCases || []
        : activeProblem.testCases?.slice(0, 1) || [];

      const res = await apiFetch('/code/execute', {
        method: 'POST',
        body: JSON.stringify({
          language,
          code: currentCode,
          testCases,
          stdin: testCases[0]?.stdin || '',
        }),
      });

      if (res.mode === 'testcases') {
        const pct = res.totalCount > 0 ? Math.round((res.passedCount / res.totalCount) * 100) : 0;
        setProblemScores((prev) => ({
          ...prev,
          [activeProblemIdx]: Math.max(prev[activeProblemIdx] || 0, pct),
        }));
        setConsoleState({
          running: false,
          output: `Passed ${res.passedCount} / ${res.totalCount} test cases`,
          error: res.stderr || '',
          testResults: res.results || [],
        });
      } else {
        setConsoleState({
          running: false,
          output: res.stdout || '(no stdout)',
          error: res.stderr || '',
          testResults: null,
        });
      }
    } catch (err) {
      setConsoleState({
        running: false,
        output: '',
        error: err.message,
        testResults: null,
      });
    }
  };

  const handleSubmitRound = async () => {
    setStage('submitting');
    // Evaluate any un-run problems against their test cases first
    const scoresCopy = { ...problemScores };
    for (let i = 0; i < problems.length; i++) {
      if (scoresCopy[i] === undefined && problems[i]?.testCases?.length) {
        try {
          const code = codeMap[i]?.[language] || problems[i].starterCode?.[language] || '';
          const res = await apiFetch('/code/execute', {
            method: 'POST',
            body: JSON.stringify({
              language,
              code,
              testCases: problems[i].testCases,
            }),
          });
          scoresCopy[i] =
            res.totalCount > 0 ? Math.round((res.passedCount / res.totalCount) * 100) : 0;
        } catch {
          scoresCopy[i] = 0;
        }
      }
    }

    const total = problems.length;
    const avgScore =
      total > 0
        ? Math.round(
            problems.reduce((acc, _, idx) => acc + (scoresCopy[idx] ?? 0), 0) / total
          )
        : 0;

    try {
      await advanceDriveOrFinish(
        drive,
        {
          roundName: `DSA Coding`,
          roundKey: 'dsa',
          difficulty,
          totalQuestions: total,
          attempted: total,
          skipped: false,
          score: avgScore,
          details: {
            problems: problems.map((p, idx) => ({
              title: p.title,
              score: scoresCopy[idx] ?? 0,
            })),
          },
        },
        navigate
      );
    } catch (err) {
      setError(err.message);
      setStage('ide');
    }
  };

  if (stage === 'entry' || stage === 'loading' || stage === 'submitting') {
    return (
      <div className="min-h-screen bg-[#F7F7F5] text-[#111317] pb-20">
        <Navbar />
        <main className="max-w-4xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12 space-y-8">
          <button
            type="button"
            onClick={() => navigate('/drive')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#686762] hover:text-[#111317] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Roadmap
          </button>

          <div className="grid grid-cols-4 gap-2.5">
            {drive.roundsConfig.map((r, i) => (
              <div
                key={r.roundKey}
                className={`h-1 rounded-full ${
                  i <= drive.currentRoundIndex ? 'bg-[#111317]' : 'bg-black/10'
                }`}
              />
            ))}
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#C85A32]">
              ROUND {drive.currentRoundIndex + 1} OF {drive.roundsConfig.length}
            </div>
            <h1 className="font-serif-editorial text-4xl sm:text-5xl font-bold text-[#111317]">
              DSA Coding
            </h1>
            <p className="text-sm text-[#686762]">
              Fresh algorithmic problems in Python, C++, or Java — zero repeats from past drives.
            </p>
          </div>

          {error && (
            <div className="p-4 rounded-xl bg-[#C85A32]/10 border border-[#C85A32]/25 text-sm text-[#9E3F1D]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            {['Easy', 'Medium', 'Hard'].map((diff) => {
              const selected = difficulty === diff;
              return (
                <button
                  key={diff}
                  type="button"
                  disabled={stage !== 'entry'}
                  onClick={() => setDifficulty(diff)}
                  className={`p-5 rounded-2xl text-left border transition-all cursor-pointer ${
                    selected
                      ? 'bg-[#111317] text-[#F7F7F5] border-[#111317]'
                      : 'bg-white text-[#111317] border-black/8 hover:border-black/20'
                  }`}
                >
                  <div className="text-base font-semibold">{diff}</div>
                  <div className={`text-xs mt-1 ${selected ? 'text-white/65' : 'text-[#686762]'}`}>
                    {diff === 'Easy'
                      ? 'Arrays, strings, hashing'
                      : diff === 'Medium'
                      ? 'Trees, sliding window, DP'
                      : 'Graphs, advanced DP, greedy'}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="kora-card p-5 flex items-center justify-between">
            <div className="text-xs font-semibold text-[#111317]">Number of problems</div>
            <div className="flex gap-2">
              {[1, 2, 3].map((c) => (
                <button
                  key={c}
                  type="button"
                  disabled={stage !== 'entry'}
                  onClick={() => setProblemCount(c)}
                  className={`px-4 py-1.5 rounded-full text-xs font-medium cursor-pointer ${
                    problemCount === c
                      ? 'bg-[#C85A32] text-white'
                      : 'bg-[#F7F7F5] text-[#52524E] hover:bg-black/8'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={stage !== 'entry'}
              onClick={startDsaRound}
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#111317] text-[#F7F7F5] text-sm font-medium hover:bg-[#1E222A] transition-colors disabled:opacity-60 cursor-pointer"
            >
              {stage !== 'entry' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>
                    {stage === 'submitting' ? 'Saving DSA score...' : 'Synthesizing fresh DSA problem...'}
                  </span>
                </>
              ) : (
                <>
                  <span>Start {difficulty} coding round</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <button
              type="button"
              disabled={stage !== 'entry'}
              onClick={skipDsaRound}
              className="inline-flex items-center gap-1.5 px-6 py-3.5 rounded-full bg-white border border-black/12 text-[#111317] text-sm font-medium hover:bg-black/[0.03] cursor-pointer"
            >
              <SkipForward className="w-4 h-4" />
              <span>Skip this round</span>
            </button>
          </div>
        </main>
      </div>
    );
  }

  // FULL-SCREEN SPLIT-PANE DSA CODING ENVIRONMENT (matches Page 15)
  return (
    <div className="h-screen flex flex-col bg-[#F7F7F5] text-[#111317] overflow-hidden">
      {/* Top IDE Bar */}
      <header className="h-16 px-4 sm:px-6 bg-[#F7F7F5] border-b border-black/8 flex items-center justify-between shrink-0 gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setStage('entry')}
            className="p-2 rounded-full hover:bg-black/5 cursor-pointer shrink-0"
            title="Back to round settings"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <div className="text-[10px] font-semibold tracking-[0.14em] uppercase text-[#686762]">
              DSA CODING · {difficulty.toUpperCase()}
            </div>
            <div className="font-serif-editorial text-lg sm:text-xl font-bold truncate">
              {activeProblem?.title}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {problems.length > 1 && (
            <div className="hidden sm:flex items-center gap-1 mr-2">
              {problems.map((p, idx) => (
                <button
                  key={p.id || idx}
                  type="button"
                  onClick={() => {
                    setActiveProblemIdx(idx);
                    setConsoleState({
                      running: false,
                      output: 'Run your code to see output',
                      error: '',
                      testResults: null,
                    });
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer ${
                    idx === activeProblemIdx
                      ? 'bg-[#111317] text-white'
                      : 'bg-white border border-black/10 text-[#686762]'
                  }`}
                >
                  P{idx + 1}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={handleSubmitRound}
            className="px-5 py-2 rounded-full bg-[#111317] text-[#F7F7F5] text-xs font-semibold hover:bg-[#1E222A] transition-colors cursor-pointer"
          >
            Submit
          </button>
        </div>
      </header>

      {/* Mobile Tab Switcher */}
      <div className="lg:hidden grid grid-cols-2 border-b border-black/8 bg-white shrink-0">
        <button
          type="button"
          onClick={() => setMobileTab('problem')}
          className={`py-2.5 text-xs font-semibold ${
            mobileTab === 'problem' ? 'border-b-2 border-[#C85A32] text-[#111317]' : 'text-[#686762]'
          }`}
        >
          Problem Statement
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('editor')}
          className={`py-2.5 text-xs font-semibold ${
            mobileTab === 'editor' ? 'border-b-2 border-[#C85A32] text-[#111317]' : 'text-[#686762]'
          }`}
        >
          Code & Console
        </button>
      </div>

      {/* Split Pane Body */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0">
        {/* Left Pane: Problem Description */}
        <section
          className={`lg:col-span-5 bg-[#F7F7F5] p-5 sm:p-7 overflow-y-auto border-r border-black/8 space-y-6 ${
            mobileTab === 'problem' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="flex items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-[#C85A32]/12 text-[#C85A32] text-xs font-semibold">
              {activeProblem?.difficulty}
            </span>
            <span className="text-xs text-[#686762]">{activeProblem?.topic}</span>
          </div>

          <div className="text-sm leading-relaxed text-[#111317] whitespace-pre-line">
            {activeProblem?.description}
          </div>

          {activeProblem?.examples?.length > 0 && (
            <div className="space-y-3">
              {activeProblem.examples.map((ex, i) => (
                <div key={i} className="space-y-1.5">
                  <div className="text-xs font-semibold text-[#111317]">Example {i + 1}</div>
                  <div className="p-4 rounded-xl bg-black/[0.04] font-mono-code text-xs text-[#111317] space-y-1">
                    <div>
                      <span className="text-[#686762]">Input:</span> {ex.input}
                    </div>
                    <div>
                      <span className="text-[#686762]">Output:</span> {ex.output}
                    </div>
                    {ex.explanation && (
                      <div className="text-[#686762] pt-1 font-sans">{ex.explanation}</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeProblem?.constraints?.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#111317]">Constraints</div>
              <ul className="list-disc pl-5 text-xs text-[#686762] space-y-1 font-mono-code">
                {activeProblem.constraints.map((c, idx) => (
                  <li key={idx}>{c}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="text-xs text-[#686762]">
            Expected: {activeProblem?.expectedComplexity}
          </div>
        </section>

        {/* Right Pane: Dark Studio Code Editor + Console */}
        <section
          className={`lg:col-span-7 bg-[#111317] text-[#F7F7F5] flex flex-col min-h-0 ${
            mobileTab === 'editor' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {/* Editor Toolbar */}
          <div className="h-12 px-4 sm:px-5 border-b border-white/10 flex items-center justify-between shrink-0">
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="bg-transparent text-xs font-medium text-[#F7F7F5] border border-white/15 rounded-lg px-2.5 py-1.5 focus:outline-none cursor-pointer"
            >
              {Object.entries(LANG_LABELS).map(([k, label]) => (
                <option key={k} value={k} className="bg-[#111317] text-[#F7F7F5]">
                  {label}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={consoleState.running}
                onClick={() => runCode(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/18 text-xs font-medium text-[#F7F7F5] transition-colors cursor-pointer disabled:opacity-50"
              >
                {consoleState.running ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current" />
                )}
                <span>Run code</span>
              </button>
            </div>
          </div>

          {/* Code Editor with Line Gutter */}
          <div className="flex-1 min-h-0 flex bg-[#111317] overflow-hidden">
            <div
              aria-hidden="true"
              className="w-11 py-5 pr-2 text-right select-none font-mono-code text-[12px] leading-6 text-white/25 bg-[#0E1014] border-r border-white/[0.06] overflow-hidden shrink-0"
            >
              {currentCode.split('\n').map((_, idx) => (
                <div key={idx}>{idx + 1}</div>
              ))}
            </div>
            <textarea
              value={currentCode}
              onChange={(e) => updateCode(e.target.value)}
              onKeyDown={handleKeyDown}
              spellCheck={false}
              className="flex-1 h-full bg-[#111317] text-[#E6E6E1] font-mono-code text-[13px] leading-6 p-5 resize-none focus:outline-none dark-scroll"
              placeholder="Write your solution here..."
            />
          </div>

          {/* Console Output */}
          <div className="h-48 sm:h-56 border-t border-white/10 bg-[#0D0F12] p-4 sm:p-5 overflow-y-auto dark-scroll shrink-0 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold tracking-[0.14em] uppercase text-white/45">
                CONSOLE
              </span>
              {problemScores[activeProblemIdx] !== undefined && (
                <span className="text-xs font-semibold text-[#D4933E]">
                  Best: {problemScores[activeProblemIdx]}% passed
                </span>
              )}
            </div>

            {consoleState.error && (
              <pre className="text-xs font-mono-code text-[#E57350] whitespace-pre-wrap">
                {consoleState.error}
              </pre>
            )}

            {consoleState.output && (
              <div className="text-xs font-mono-code text-white/80 whitespace-pre-wrap">
                {consoleState.output}
              </div>
            )}

            {consoleState.testResults && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                {consoleState.testResults.map((tr) => (
                  <div
                    key={tr.index}
                    className={`p-2.5 rounded-xl border text-xs font-mono-code flex items-start gap-2 ${
                      tr.passed
                        ? 'bg-[#1E6B43]/15 border-[#1E6B43]/40 text-[#86EFAC]'
                        : 'bg-[#C85A32]/15 border-[#C85A32]/40 text-[#FCA5A5]'
                    }`}
                  >
                    {tr.passed ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold">
                        Case {tr.index} {tr.isHidden ? '(Hidden)' : ''} · {tr.runtimeMs}ms
                      </div>
                      {!tr.passed && !tr.isHidden && (
                        <div className="text-[11px] opacity-85 truncate">
                          Expected: {tr.expectedOutput} | Got: {tr.actualOutput || '(empty)'}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
