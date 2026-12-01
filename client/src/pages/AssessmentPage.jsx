import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, ArrowRight, Eye, Loader2, SkipForward } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { apiFetch } from '../utils/api';
import { advanceDriveOrFinish, getActiveDrive, saveActiveDrive } from '../utils/driveFlow';

export default function AssessmentPage() {
  const navigate = useNavigate();
  const [drive, setDrive] = useState(() => getActiveDrive());

  const currentConfig = drive?.roundsConfig?.[drive.currentRoundIndex];

  const [stage, setStage] = useState('entry'); // 'entry' | 'loading' | 'test' | 'submitting'
  const [difficulty, setDifficulty] = useState(currentConfig?.difficulty || 'Medium');
  const [questionCount, setQuestionCount] = useState(currentConfig?.count || 15);
  const [questions, setQuestions] = useState([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState({}); // { index: optionIndex }
  const [markedReview, setMarkedReview] = useState({}); // { index: true }
  const [visited, setVisited] = useState({ 0: true });
  const [tabSwitches, setTabSwitches] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(600);
  const [totalSeconds, setTotalSeconds] = useState(600);
  const [error, setError] = useState('');
  const submittedRef = useRef(false);

  useEffect(() => {
    if (!drive || !currentConfig || !['aptitude', 'cs_core'].includes(currentConfig.roundKey)) {
      navigate('/drive', { replace: true });
    } else {
      setDifficulty(currentConfig.difficulty || 'Medium');
      setQuestionCount(currentConfig.count || 15);
      setStage('entry');
      setQuestions([]);
      setAnswers({});
      setMarkedReview({});
      setVisited({ 0: true });
      setCurrentIdx(0);
      setTabSwitches(0);
      submittedRef.current = false;
    }
  }, [drive?.currentRoundIndex]);

  // Tab switch detection during active test
  useEffect(() => {
    if (stage !== 'test') return;
    const onVis = () => {
      if (document.hidden) setTabSwitches((t) => t + 1);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [stage]);

  // Countdown timer
  useEffect(() => {
    if (stage !== 'test') return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleSubmitRound();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [stage, questions]);

  if (!drive || !currentConfig) return null;

  const totalSteps = drive.roundsConfig.length;
  const activeStepNumber = drive.currentRoundIndex + 1;
  const countChoices = [10, 15, 20, 30, 40, 50];

  const startRound = async () => {
    setError('');
    setStage('loading');
    try {
      const data = await apiFetch('/rounds/generate-mcq', {
        method: 'POST',
        body: JSON.stringify({
          roundType: currentConfig.roundKey,
          difficulty,
          count: questionCount,
        }),
      });
      if (!data.questions?.length) {
        throw new Error('No questions returned. Please try again.');
      }
      setQuestions(data.questions);
      // Allocate ~1 min per question (adjusted slightly by difficulty)
      const perQuestionSec = difficulty === 'Hard' ? 65 : difficulty === 'Medium' ? 50 : 40;
      const alloc = Math.max(300, data.questions.length * perQuestionSec);
      setTotalSeconds(alloc);
      setSecondsLeft(alloc);
      setStage('test');
    } catch (err) {
      setError(err.message);
      setStage('entry');
    }
  };

  const skipThisRound = async () => {
    const updatedConfig = drive.roundsConfig.map((r, i) =>
      i === drive.currentRoundIndex ? { ...r, skipped: true } : r
    );
    const updatedDrive = { ...drive, roundsConfig: updatedConfig };
    saveActiveDrive(updatedDrive);
    setDrive(updatedDrive);

    const nextIdx = updatedConfig.findIndex((r, i) => i > drive.currentRoundIndex && !r.skipped);
    if (nextIdx !== -1) {
      const nextDrive = { ...updatedDrive, currentRoundIndex: nextIdx };
      saveActiveDrive(nextDrive);
      setDrive(nextDrive);
      const nextRound = updatedConfig[nextIdx];
      if (nextRound.roundKey === 'dsa') navigate('/dsa', { replace: true });
      else if (nextRound.roundKey === 'interview') navigate('/interview?mode=drive', { replace: true });
    } else {
      // No remaining rounds -> finalize if at least one round completed, else back to drive
      if ((updatedDrive.completedRounds || []).length > 0) {
        setStage('submitting');
        await advanceDriveOrFinish(
          updatedDrive,
          {
            roundName: currentConfig.roundName,
            roundKey: currentConfig.roundKey,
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
    }
  };

  const handleSubmitRound = async () => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    setStage('submitting');

    let correct = 0;
    let attempted = 0;
    questions.forEach((q, idx) => {
      if (answers[idx] !== undefined) {
        attempted++;
        if (answers[idx] === q.correctIndex) correct++;
      }
    });

    const score = questions.length > 0 ? Math.round((correct / questions.length) * 100) : 0;

    try {
      await advanceDriveOrFinish(
        drive,
        {
          roundName: `${currentConfig.roundName}`,
          roundKey: currentConfig.roundKey,
          difficulty,
          totalQuestions: questions.length,
          attempted,
          skipped: false,
          score,
          details: { correct, tabSwitches },
        },
        navigate
      );
    } catch (err) {
      submittedRef.current = false;
      setError(err.message);
      setStage('test');
    }
  };

  const goToQuestion = (idx) => {
    setCurrentIdx(idx);
    setVisited((v) => ({ ...v, [idx]: true }));
  };

  const formatTimer = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // ENTRY SCREEN (matches Page 12 of PDF)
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

          {/* Top step bars */}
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
              ROUND {activeStepNumber} OF {totalSteps}
            </div>
            <h1 className="font-serif-editorial text-4xl sm:text-5xl font-bold text-[#111317]">
              {currentConfig.roundName}
            </h1>
            <p className="text-sm text-[#686762]">
              Choose your difficulty and question count, or skip this round.
            </p>
          </div>

          {error && (
            <div className="p-4 rounded-xl bg-[#C85A32]/10 border border-[#C85A32]/25 text-sm text-[#9E3F1D]">
              {error}
            </div>
          )}

          {/* Difficulty Selector Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            {[
              { name: 'Easy', hint: 'Core fundamentals' },
              { name: 'Medium', hint: 'Standard drive level' },
              { name: 'Hard', hint: 'High-bar product tier' },
            ].map((d) => {
              const selected = difficulty === d.name;
              return (
                <button
                  key={d.name}
                  type="button"
                  disabled={stage !== 'entry'}
                  onClick={() => setDifficulty(d.name)}
                  className={`p-5 rounded-2xl text-left border transition-all cursor-pointer ${
                    selected
                      ? 'bg-[#111317] text-[#F7F7F5] border-[#111317]'
                      : 'bg-white text-[#111317] border-black/8 hover:border-black/20'
                  }`}
                >
                  <div className="text-base font-semibold">{d.name}</div>
                  <div className={`text-xs mt-1 ${selected ? 'text-white/65' : 'text-[#686762]'}`}>
                    {d.hint}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Question count pills */}
          <div className="kora-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs font-semibold text-[#111317]">Question count</div>
            <div className="flex flex-wrap gap-2">
              {countChoices.map((c) => (
                <button
                  key={c}
                  type="button"
                  disabled={stage !== 'entry'}
                  onClick={() => setQuestionCount(c)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                    questionCount === c
                      ? 'bg-[#C85A32] text-white'
                      : 'bg-[#F7F7F5] text-[#52524E] hover:bg-black/8'
                  }`}
                >
                  {c} Qs
                </button>
              ))}
            </div>
          </div>

          <div className="kora-card p-4 text-xs text-[#686762]">
            Skipped rounds are excluded from your final score — only rounds you attempt are counted.
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={stage !== 'entry'}
              onClick={startRound}
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#111317] text-[#F7F7F5] text-sm font-medium hover:bg-[#1E222A] transition-colors disabled:opacity-60 cursor-pointer"
            >
              {stage === 'loading' || stage === 'submitting' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>
                    {stage === 'submitting'
                      ? 'Computing scorecard...'
                      : `Generating ${questionCount} fresh questions...`}
                  </span>
                </>
              ) : (
                <>
                  <span>Start {difficulty} round</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <button
              type="button"
              disabled={stage !== 'entry'}
              onClick={skipThisRound}
              className="inline-flex items-center gap-1.5 px-6 py-3.5 rounded-full bg-white border border-black/12 text-[#111317] text-sm font-medium hover:bg-black/[0.03] transition-colors cursor-pointer"
            >
              <SkipForward className="w-4 h-4" />
              <span>Skip this round</span>
            </button>
          </div>
        </main>
      </div>
    );
  }

  // ACTIVE MCQ TEST INTERFACE (matches Pages 13 & 14)
  const q = questions[currentIdx];
  const letters = ['A', 'B', 'C', 'D'];
  const isLast = currentIdx === questions.length - 1;
  const timerRatio = totalSeconds > 0 ? Math.max(0, Math.min(1, secondsLeft / totalSeconds)) : 1;
  const ringCircumference = 2 * Math.PI * 24;
  const ringOffset = ringCircumference * (1 - timerRatio);
  const answeredCount = Object.keys(answers).length;
  const progressPct = questions.length > 0 ? Math.round(((currentIdx + 1) / questions.length) * 100) : 0;

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#111317] py-6 sm:py-10 px-4 sm:px-6 lg:px-10">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="h-1 w-full rounded-full bg-black/[0.06] overflow-hidden">
          <div
            className="h-full bg-[#C85A32] transition-[width] duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => setStage('entry')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#686762] hover:text-[#111317] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Round settings
            </button>
            <div className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#C85A32]">
              {currentConfig.roundName.toUpperCase()} · {difficulty.toUpperCase()}
            </div>
            <h1 className="font-serif-editorial text-2xl sm:text-3xl font-bold text-[#111317]">
              Question {currentIdx + 1}{' '}
              <span className="text-lg font-normal text-[#686762]">/ {questions.length}</span>
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white border border-black/8 text-xs font-medium text-[#52524E]">
              <span>Answered</span>
              <strong className="text-[#111317]">{answeredCount}/{questions.length}</strong>
            </div>

            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white border border-black/8 text-xs font-medium text-[#52524E]">
              <Eye className="w-3.5 h-3.5 text-[#686762]" />
              <span>Tab switches</span>
              <strong className="text-[#111317]">{tabSwitches}</strong>
            </div>

            <div className="relative w-14 h-14 flex items-center justify-center bg-white rounded-full shadow-xs">
              <svg className="w-14 h-14 -rotate-90" viewBox="0 0 56 56">
                <circle
                  cx="28"
                  cy="28"
                  r="24"
                  fill="none"
                  stroke="rgba(17,19,23,0.08)"
                  strokeWidth="3.5"
                />
                <circle
                  cx="28"
                  cy="28"
                  r="24"
                  fill="none"
                  stroke={secondsLeft < 60 ? '#D9383A' : '#C85A32'}
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="transition-[stroke-dashoffset] duration-700 ease-linear"
                />
              </svg>
              <span className="absolute font-mono-code text-[11px] font-bold text-[#111317]">
                {formatTimer(secondsLeft)}
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Question & Options */}
          <div className="lg:col-span-8 space-y-5">
            <AnimatePresence mode="wait">
              <motion.div
                key={q.id || currentIdx}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.18 }}
                className="space-y-4"
              >
                <div className="text-xs font-medium text-[#686762]">{q.topic}</div>
                <h2 className="font-serif-editorial text-xl sm:text-2xl font-bold text-[#111317] leading-snug">
                  {q.question}
                </h2>

                <div className="space-y-3 pt-1">
                  {q.options.map((opt, optIdx) => {
                    const isSelected = answers[currentIdx] === optIdx;
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        onClick={() => setAnswers((prev) => ({ ...prev, [currentIdx]: optIdx }))}
                        className={`w-full p-4 sm:p-5 rounded-2xl border text-left flex items-center gap-4 transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-white border-[#111317] ring-1 ring-[#111317]'
                            : 'bg-white border-black/8 hover:border-black/25'
                        }`}
                      >
                        <span
                          className={`w-7 h-7 rounded-full text-xs font-semibold flex items-center justify-center shrink-0 transition-colors ${
                            isSelected
                              ? 'bg-[#111317] text-[#F7F7F5]'
                              : 'bg-[#F3F2EE] text-[#52524E]'
                          }`}
                        >
                          {letters[optIdx]}
                        </span>
                        <span className="text-sm sm:text-[15px] text-[#111317]">{opt}</span>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            </AnimatePresence>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={currentIdx === 0}
                  onClick={() => goToQuestion(currentIdx - 1)}
                  className="px-5 py-2.5 rounded-full bg-white border border-black/10 text-xs font-medium text-[#111317] disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setMarkedReview((prev) => ({ ...prev, [currentIdx]: !prev[currentIdx] }))
                  }
                  className={`px-5 py-2.5 rounded-full border text-xs font-medium cursor-pointer transition-colors ${
                    markedReview[currentIdx]
                      ? 'bg-[#D4933E]/15 border-[#D4933E] text-[#8F5C16]'
                      : 'bg-white border-black/10 text-[#111317]'
                  }`}
                >
                  {markedReview[currentIdx] ? 'Marked for review' : 'Mark for review'}
                </button>
              </div>

              {isLast ? (
                <button
                  type="button"
                  onClick={handleSubmitRound}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#C85A32] text-white text-xs font-semibold hover:bg-[#B24B26] transition-colors cursor-pointer"
                >
                  <span>Submit round</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => goToQuestion(currentIdx + 1)}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#111317] text-[#F7F7F5] text-xs font-medium hover:bg-[#1E222A] transition-colors cursor-pointer"
                >
                  <span>Next</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Question Palette */}
          <div className="lg:col-span-4">
            <div className="kora-card p-5 space-y-4">
              <div className="text-xs font-semibold text-[#111317]">Question palette</div>
              <div className="grid grid-cols-5 sm:grid-cols-6 lg:grid-cols-5 gap-2 max-h-72 overflow-y-auto pr-1">
                {questions.map((_, idx) => {
                  const isCurrent = idx === currentIdx;
                  const isAnswered = answers[idx] !== undefined;
                  const isReview = markedReview[idx];

                  let cls = 'bg-[#FAFAF8] text-[#686762] border-black/10';
                  if (isReview) cls = 'bg-[#D4933E]/15 text-[#8F5C16] border-[#D4933E]';
                  else if (isAnswered) cls = 'bg-[#C85A32]/12 text-[#9E3F1D] border-[#C85A32]/50';

                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => goToQuestion(idx)}
                      className={`h-9 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${cls} ${
                        isCurrent ? 'ring-2 ring-[#111317] text-[#111317]' : ''
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-black/6 space-y-1.5 text-[11px] text-[#686762]">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#C85A32]" />
                  <span>Answered ({Object.keys(answers).length})</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#D4933E]" />
                  <span>Marked for review ({Object.values(markedReview).filter(Boolean).length})</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-black/12" />
                  <span>
                    Not visited ({questions.length - Object.keys(visited).length})
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleSubmitRound}
                className="w-full py-2.5 rounded-full bg-[#111317] text-[#F7F7F5] text-xs font-medium hover:bg-[#1E222A] transition-colors cursor-pointer"
              >
                Finish & submit round
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
