import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Clock, Layers, RotateCcw, SkipForward } from 'lucide-react';
import { Navbar } from '../components/Navbar';

const INITIAL_ROUNDS = [
  {
    number: '01',
    roundKey: 'aptitude',
    roundName: 'Aptitude',
    subtitle: 'Quantitative and logical reasoning',
    difficulty: 'Medium',
    count: 15,
    countOptions: [10, 15, 20, 30, 40, 50],
    skipped: false,
  },
  {
    number: '02',
    roundKey: 'cs_core',
    roundName: 'CS Core Subjects',
    subtitle: 'OS, DBMS, networks, fundamentals',
    difficulty: 'Medium',
    count: 15,
    countOptions: [10, 15, 20, 30, 40, 50],
    skipped: false,
  },
  {
    number: '03',
    roundKey: 'dsa',
    roundName: 'DSA Coding',
    subtitle: 'Algorithmic problems, any language',
    difficulty: 'Medium',
    count: 1,
    countOptions: [1, 2, 3],
    skipped: false,
  },
  {
    number: '04',
    roundKey: 'interview',
    roundName: 'Kora AI Interview',
    subtitle: 'Voice-only, based on your resume',
    difficulty: 'Standard',
    count: 20,
    countOptions: [
      { label: 'Quick 10 mins', value: 10 },
      { label: 'Standard 20 mins', value: 20 },
      { label: 'Deep 30 mins', value: 30 },
    ],
    skipped: false,
  },
];

export default function DriveConfiguratorPage() {
  const navigate = useNavigate();
  const [rounds, setRounds] = useState(INITIAL_ROUNDS);

  const updateRound = (idx, patch) => {
    setRounds((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const activeRounds = rounds.filter((r) => !r.skipped);

  const estimatedMinutes = activeRounds.reduce((sum, r) => {
    if (r.roundKey === 'aptitude' || r.roundKey === 'cs_core') return sum + Math.round(r.count * 0.85);
    if (r.roundKey === 'dsa') return sum + r.count * 20;
    return sum + r.count;
  }, 0);

  const startDrive = () => {
    if (activeRounds.length === 0) return;

    const driveSession = {
      mode: 'Full Drive',
      label: 'Full Drive',
      roundsConfig: rounds.map((r) => ({
        roundKey: r.roundKey,
        roundName: r.roundName,
        difficulty: r.difficulty,
        count: r.count,
        skipped: r.skipped,
      })),
      currentRoundIndex: rounds.findIndex((r) => !r.skipped),
      completedRounds: [],
    };

    sessionStorage.setItem('kora_active_drive', JSON.stringify(driveSession));
    const first = rounds[driveSession.currentRoundIndex];
    if (first.roundKey === 'aptitude' || first.roundKey === 'cs_core') {
      navigate('/assessment');
    } else if (first.roundKey === 'dsa') {
      navigate('/dsa');
    } else {
      navigate('/interview?mode=drive');
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#111317] pb-24">
      <Navbar />

      <main className="max-w-4xl mx-auto px-4 sm:px-6 pt-10 sm:pt-14 space-y-8">
        <button
          type="button"
          onClick={() => navigate('/overview')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#686762] hover:text-[#111317] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to overview
        </button>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2.5">
            <div className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#C85A32]">
              DRIVE BUILDER
            </div>
            <h1 className="font-serif-editorial text-4xl sm:text-5xl font-bold tracking-tight text-[#111317]">
              Placement Drive
            </h1>
            <p className="text-sm sm:text-[15px] text-[#686762] max-w-lg leading-relaxed">
              Four rounds, in order. Choose a difficulty and question count for each, or skip it — skipped rounds never count toward your score.
            </p>
          </div>

          <div className="flex items-center gap-3 text-xs text-[#686762] bg-white px-4 py-2.5 rounded-2xl border border-black/[0.08] shrink-0">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#111317]">
              <Layers className="w-3.5 h-3.5 text-[#C85A32]" />
              {activeRounds.length}/4 rounds
            </span>
            <span className="text-black/20">·</span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              ~{estimatedMinutes} min
            </span>
          </div>
        </div>

        {/* Rounds List */}
        <div className="space-y-4">
          {rounds.map((r, idx) => (
            <motion.div
              key={r.roundKey}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
              className={`kora-card p-6 sm:p-7 transition-all ${
                r.skipped ? 'opacity-60 bg-[#FAFAF8]' : 'bg-white hover:border-black/15'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-5">
                  <div className="font-serif-editorial text-2xl sm:text-3xl font-bold text-[#C85A32] leading-none pt-0.5">
                    {r.number}
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-semibold text-[#111317]">
                      {r.roundName}
                    </h2>
                    <p className="text-xs sm:text-sm text-[#686762] mt-0.5">{r.subtitle}</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => updateRound(idx, { skipped: !r.skipped })}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium border self-start sm:self-center cursor-pointer transition-colors ${
                    r.skipped
                      ? 'bg-[#111317] text-[#F7F7F5] border-[#111317]'
                      : 'bg-white text-[#686762] border-black/12 hover:text-[#111317] hover:border-black/25'
                  }`}
                >
                  {r.skipped ? (
                    <>
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Include round</span>
                    </>
                  ) : (
                    <>
                      <SkipForward className="w-3.5 h-3.5" />
                      <span>Skip round</span>
                    </>
                  )}
                </button>
              </div>

              {!r.skipped && (
                <div className="mt-5 pt-5 border-t border-black/[0.06] flex flex-col md:flex-row md:items-center justify-between gap-4">
                  {r.roundKey !== 'interview' ? (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-medium text-[#686762] mr-1.5">Difficulty</span>
                      {['Easy', 'Medium', 'Hard'].map((diff) => (
                        <button
                          key={diff}
                          type="button"
                          onClick={() => updateRound(idx, { difficulty: diff })}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                            r.difficulty === diff
                              ? 'bg-[#111317] text-[#F7F7F5]'
                              : 'bg-[#F7F7F5] text-[#52524E] hover:bg-black/[0.07]'
                          }`}
                        >
                          {diff}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="text-xs text-[#686762]">
                      Adaptive resume deep-dive + live code/SQL review
                    </div>
                  )}

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-medium text-[#686762] mr-1.5">
                      {r.roundKey === 'interview'
                        ? 'Duration'
                        : r.roundKey === 'dsa'
                        ? 'Problems'
                        : 'Questions'}
                    </span>
                    {r.countOptions.map((opt) => {
                      const val = typeof opt === 'object' ? opt.value : opt;
                      const lbl = typeof opt === 'object' ? opt.label : String(opt);
                      const isSelected = r.count === val;
                      return (
                        <button
                          key={val}
                          type="button"
                          onClick={() =>
                            updateRound(idx, {
                              count: val,
                              ...(r.roundKey === 'interview' ? { difficulty: lbl } : {}),
                            })
                          }
                          className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[#C85A32] text-white'
                              : 'bg-[#F7F7F5] text-[#52524E] hover:bg-black/[0.07]'
                          }`}
                        >
                          {lbl}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </motion.div>
          ))}
        </div>

        {/* Sticky Executive Launch Bar */}
        <div className="kora-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white">
          <div className="text-xs text-[#686762]">
            {activeRounds.length} of 4 rounds active · Skipped rounds are excluded from your final score.
          </div>
          <button
            type="button"
            disabled={activeRounds.length === 0}
            onClick={startDrive}
            className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-[#111317] text-[#F7F7F5] text-sm font-medium hover:bg-[#1E222A] transition-colors disabled:opacity-50 cursor-pointer shrink-0"
          >
            <span>Begin round {rounds.findIndex((r) => !r.skipped) + 1 || 1}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </main>
    </div>
  );
}
