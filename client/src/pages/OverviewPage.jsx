import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowRight,
  Award,
  Calculator,
  CheckCircle2,
  Code2,
  Cpu,
  Mic,
  TrendingUp,
  X,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../utils/api';

gsap.registerPlugin(ScrollTrigger);

function AnimatedNumber({ value }) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (value === null || value === undefined) return;
    const target = Number(value) || 0;
    const duration = 650;
    const startTime = performance.now();

    let rafId;
    const tick = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(target * eased));
      if (progress < 1) rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value]);

  if (value === null || value === undefined) return <span>—</span>;
  return <span>{display}</span>;
}

export default function OverviewPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const containerRef = useRef(null);

  const [attempts, setAttempts] = useState([]);
  const [stats, setStats] = useState({
    totalAttempts: 0,
    interviewsTaken: 0,
    bestScore: null,
    latestScore: null,
  });
  const [loading, setLoading] = useState(true);

  // Practice Sprint Configurator Modal
  const [sprintModal, setSprintModal] = useState(null);
  const [sprintDifficulty, setSprintDifficulty] = useState('Medium');
  const [sprintCount, setSprintCount] = useState(10);

  useEffect(() => {
    let active = true;
    apiFetch('/attempts')
      .then((res) => {
        if (!active) return;
        setAttempts(res.attempts || []);
        setStats(
          res.stats || {
            totalAttempts: 0,
            interviewsTaken: 0,
            bestScore: null,
            latestScore: null,
          }
        );
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Clean GSAP entrance animations with clearProps so CSS hover/transitions NEVER conflict
  useEffect(() => {
    if (loading) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.hero-stagger',
        { y: 20, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.6,
          stagger: 0.07,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        }
      );

      gsap.fromTo(
        '.mode-card-reveal',
        { y: 22, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.55,
          stagger: 0.1,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: '.modes-section',
            start: 'top 95%',
            once: true,
          },
        }
      );

      gsap.fromTo(
        '.practice-reveal',
        { y: 18, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.5,
          stagger: 0.08,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: '.practice-section',
            start: 'top 95%',
            once: true,
          },
        }
      );
    }, containerRef);

    return () => ctx.revert();
  }, [loading]);

  const firstName = (user?.fullName || 'Candidate').split(' ')[0].toUpperCase();

  // Build 5-bar chart from latest 5 attempts (chronological left->right)
  const recentFive = attempts.slice(0, 5).reverse();
  const barData =
    recentFive.length > 0
      ? [
          ...Array(Math.max(0, 5 - recentFive.length)).fill({ score: 20, empty: true }),
          ...recentFive.map((a) => ({ score: Math.max(18, a.overallScore), raw: a.overallScore, empty: false })),
        ]
      : [28, 38, 48, 56, 64].map((s) => ({ score: s, empty: true }));

  const averageScore =
    attempts.length > 0
      ? Math.round(attempts.reduce((sum, a) => sum + (a.overallScore || 0), 0) / attempts.length)
      : null;

  const openPracticeSprint = (type) => {
    if (type === 'aptitude') {
      setSprintDifficulty('Medium');
      setSprintCount(10);
      setSprintModal({
        roundKey: 'aptitude',
        title: 'Aptitude sprint',
        subtitle: 'Fresh quantitative & logical questions generated for you.',
        countOptions: [10, 15, 20, 30],
      });
    } else if (type === 'cs_core') {
      setSprintDifficulty('Medium');
      setSprintCount(10);
      setSprintModal({
        roundKey: 'cs_core',
        title: 'CS Core refresher',
        subtitle: 'OS, DBMS, Networks & OOPS with zero repeat questions.',
        countOptions: [10, 15, 20, 30],
      });
    } else {
      setSprintDifficulty('Medium');
      setSprintCount(1);
      setSprintModal({
        roundKey: 'dsa',
        title: 'DSA Coding sprint',
        subtitle: 'Fresh algorithmic challenge in Python, C++, or Java.',
        countOptions: [1, 2, 3],
      });
    }
  };

  const launchPracticeSprint = () => {
    if (!sprintModal) return;
    const driveSession = {
      mode: 'Practice Sprint',
      label: sprintModal.title,
      roundsConfig: [
        {
          roundKey: sprintModal.roundKey,
          roundName: sprintModal.title,
          difficulty: sprintDifficulty,
          count: sprintCount,
          skipped: false,
        },
      ],
      currentRoundIndex: 0,
      completedRounds: [],
    };
    sessionStorage.setItem('kora_active_drive', JSON.stringify(driveSession));
    setSprintModal(null);

    if (sprintModal.roundKey === 'dsa') {
      navigate('/dsa');
    } else {
      navigate('/assessment');
    }
  };

  const formatDate = (iso) => {
    if (!iso) return '';
    return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
  };

  return (
    <div ref={containerRef} className="min-h-screen bg-[#F7F7F5] text-[#111317] pb-24">
      <Navbar />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 sm:pt-14 space-y-14">
        {/* Hero Section */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="hero-stagger inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.16em] uppercase text-[#C85A32]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#C85A32]" />
              <span>HELLO, {firstName}</span>
            </div>

            <h1 className="hero-stagger font-serif-editorial text-4xl sm:text-5xl lg:text-[56px] font-bold tracking-tight text-[#111317] leading-[1.05]">
              Walk into your drive already{' '}
              <span className="italic text-[#C85A32] font-semibold">been there.</span>
            </h1>

            <p className="hero-stagger text-base text-[#686762] leading-relaxed max-w-lg">
              Pick a full drive or jump straight to the interview. Skip anything you like — only attempted rounds are scored.
            </p>

            <div className="hero-stagger flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => navigate('/drive')}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#111317] text-[#F7F7F5] text-sm font-medium hover:bg-[#1E222A] transition-colors cursor-pointer shadow-sm"
              >
                <span>Start full drive</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/interview')}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white border border-black/12 text-[#111317] text-sm font-medium hover:border-black/30 hover:bg-black/[0.02] transition-colors cursor-pointer"
              >
                <Mic className="w-4 h-4 text-[#C85A32]" />
                <span>Interview only</span>
              </button>
            </div>
          </div>

          {/* Latest Score Dark Card */}
          <div className="lg:col-span-5 flex lg:justify-end">
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.45 }}
              className="kora-card-dark w-full max-w-[410px] p-7 relative overflow-hidden shadow-[0_14px_38px_rgba(17,19,23,0.14)]"
            >
              <div className="absolute -top-12 -right-12 w-40 h-40 rounded-full border border-white/[0.06] pointer-events-none" />
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold tracking-[0.14em] uppercase text-white/55">
                  LATEST SCORE
                </span>
                <span className="text-[11px] text-[#D4933E] font-medium">
                  {stats.totalAttempts > 0
                    ? `${stats.totalAttempts} session${stats.totalAttempts === 1 ? '' : 's'}`
                    : 'Ready to begin'}
                </span>
              </div>

              <div className="flex items-baseline gap-2 mt-2 mb-7">
                <div className="font-serif-editorial text-5xl sm:text-6xl font-bold text-white leading-none">
                  <AnimatedNumber value={stats.latestScore} />
                </div>
                {stats.latestScore !== null && (
                  <span className="text-sm text-white/45 font-medium">/ 100</span>
                )}
              </div>

              <div className="grid grid-cols-5 gap-2.5 items-end h-16">
                {barData.map((bar, idx) => (
                  <div key={idx} className="h-full flex flex-col justify-end group/bar">
                    <motion.div
                      initial={{ height: 8 }}
                      animate={{ height: `${Math.max(20, Math.min(100, bar.score))}%` }}
                      transition={{ duration: 0.6, delay: 0.1 + idx * 0.08, ease: 'easeOut' }}
                      title={!bar.empty ? `Score: ${bar.raw}` : 'No attempt yet'}
                      className={`w-full rounded-md transition-opacity ${
                        !bar.empty
                          ? idx === barData.length - 1
                            ? 'bg-[#D4933E]'
                            : 'bg-[#C88A36]/75 group-hover/bar:bg-[#D4933E]'
                          : 'bg-white/10'
                      }`}
                    />
                  </div>
                ))}
              </div>
            </motion.div>
          </div>
        </section>

        {/* Mode A & Mode B Cards */}
        <section className="modes-section grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Mode A: Full Placement Drive */}
          <div className="mode-card-reveal">
            <button
              type="button"
              onClick={() => navigate('/drive')}
              className="w-full h-full rounded-[20px] bg-white border border-black/[0.08] hover:border-black/25 hover:shadow-[0_14px_34px_rgba(17,19,23,0.08)] transition-[border-color,box-shadow] duration-200 overflow-hidden text-left group cursor-pointer flex flex-col"
            >
              <div
                className="h-48 w-full p-7 flex items-end justify-center gap-3.5 relative overflow-hidden"
                style={{
                  background: 'linear-gradient(135deg, #F5E1CC 0%, #E3A06D 52%, #261C16 100%)',
                }}
              >
                {[
                  { h: 42, tag: '01' },
                  { h: 58, tag: '02' },
                  { h: 74, tag: '03' },
                  { h: 92, tag: '04' },
                ].map((bar, i) => (
                  <div
                    key={bar.tag}
                    style={{ height: `${bar.h}%` }}
                    className={`w-14 rounded-xl flex items-end justify-center pb-2 text-[10px] font-mono-code font-semibold transition-transform duration-300 group-hover:-translate-y-1.5 ${
                      i === 3
                        ? 'bg-[#141413] text-[#F7F7F5] shadow-lg'
                        : 'border border-black/25 bg-white/20 text-[#111317]'
                    }`}
                  >
                    {bar.tag}
                  </div>
                ))}
              </div>

              <div className="p-6 sm:p-7 bg-white flex-1 w-full flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#C85A32]">
                    MODE A
                  </div>
                  <h2 className="font-serif-editorial text-2xl font-bold text-[#111317]">
                    Full Placement Drive
                  </h2>
                  <p className="text-sm text-[#686762]">
                    Aptitude, CS Core, DSA Coding, then the AI interview.
                  </p>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-black/[0.06] text-xs font-medium text-[#111317]">
                  <span className="text-[#686762]">4 customizable rounds</span>
                  <span className="inline-flex items-center gap-1.5 group-hover:text-[#C85A32] transition-colors">
                    <span>Configure drive</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1" />
                  </span>
                </div>
              </div>
            </button>
          </div>

          {/* Mode B: Direct AI Interview — isolated dark surface immune to hover white-out */}
          <div className="mode-card-reveal">
            <button
              type="button"
              onClick={() => navigate('/interview')}
              style={{ backgroundColor: '#111317', color: '#F7F7F5' }}
              className="w-full h-full rounded-[20px] border border-white/10 hover:border-[#D4933E]/50 hover:shadow-[0_16px_40px_rgba(17,19,23,0.28)] transition-[border-color,box-shadow] duration-200 overflow-hidden text-left group cursor-pointer flex flex-col"
            >
              <div
                className="h-48 w-full relative flex items-end justify-center overflow-hidden"
                style={{
                  background:
                    'radial-gradient(circle at 50% 24%, rgba(212,147,62,0.18), rgba(24,28,36,0.95) 58%, #111317 100%)',
                }}
              >
                <span className="absolute top-4 left-5 z-10 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.08] border border-white/12 text-[10px] font-medium tracking-wider uppercase text-white/80">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#D4933E]" />
                  Voice-Only Studio
                </span>

                {/* Sleek Dark Studio Waveform + Female Interviewer Emblem */}
                <div className="relative flex flex-col items-center justify-center h-full pt-5 gap-3">
                  <div className="w-20 h-20 rounded-full bg-white/[0.06] border border-[#D4933E]/40 flex items-center justify-center shadow-[0_0_40px_rgba(212,147,62,0.2)] transition-transform duration-300 group-hover:scale-105">
                    <Mic className="w-8 h-8 text-[#D4933E]" />
                  </div>
                  <div className="flex items-center gap-1.5 h-6">
                    {[12, 22, 16, 28, 18, 24, 14].map((h, idx) => (
                      <span
                        key={idx}
                        style={{ height: `${h}px` }}
                        className="w-1 rounded-full bg-[#D4933E]/80 transition-transform duration-300 group-hover:scale-y-110"
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div
                style={{ backgroundColor: '#111317' }}
                className="p-6 sm:p-7 flex-1 w-full flex flex-col justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#D4933E]">
                    MODE B
                  </div>
                  <h2 className="font-serif-editorial text-2xl font-bold text-[#F7F7F5]">
                    Direct AI Interview
                  </h2>
                  <p className="text-sm text-white/65">
                    Upload your resume and talk with Kora — voice only.
                  </p>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-white/10 text-xs font-medium text-white/85">
                  <span className="text-white/50">Adaptive + Live Code/SQL</span>
                  <span className="inline-flex items-center gap-1.5 text-[#D4933E]">
                    <span>Enter lobby</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1" />
                  </span>
                </div>
              </div>
            </button>
          </div>
        </section>

        {/* Recommended Practice */}
        <section className="practice-section space-y-5">
          <div className="flex items-baseline justify-between">
            <h2 className="font-serif-editorial text-2xl sm:text-[26px] font-bold text-[#111317]">
              Recommended practice
            </h2>
            <span className="text-xs text-[#686762] hidden sm:inline">
              Targeted warm-ups · zero repeated questions
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="practice-reveal">
              <button
                type="button"
                onClick={() => openPracticeSprint('aptitude')}
                className="kora-card w-full p-5 sm:p-6 flex items-center justify-between text-left hover:border-black/25 hover:shadow-md transition-[border-color,box-shadow] duration-200 cursor-pointer group"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-[#F7F7F5] border border-black/[0.06] flex items-center justify-center text-[#C85A32] shrink-0">
                    <Calculator className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-[15px] font-semibold text-[#111317]">Aptitude sprint</div>
                    <div className="text-xs text-[#686762] mt-0.5">10–30 questions · customizable</div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#C85A32] transition-transform duration-200 group-hover:translate-x-1 shrink-0" />
              </button>
            </div>

            <div className="practice-reveal">
              <button
                type="button"
                onClick={() => openPracticeSprint('cs_core')}
                className="kora-card w-full p-5 sm:p-6 flex items-center justify-between text-left hover:border-black/25 hover:shadow-md transition-[border-color,box-shadow] duration-200 cursor-pointer group"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-[#F7F7F5] border border-black/[0.06] flex items-center justify-center text-[#C85A32] shrink-0">
                    <Cpu className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-[15px] font-semibold text-[#111317]">CS Core refresher</div>
                    <div className="text-xs text-[#686762] mt-0.5">OS, DBMS, CN · zero repeats</div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#C85A32] transition-transform duration-200 group-hover:translate-x-1 shrink-0" />
              </button>
            </div>

            <div className="practice-reveal">
              <button
                type="button"
                onClick={() => openPracticeSprint('dsa')}
                className="kora-card w-full p-5 sm:p-6 flex items-center justify-between text-left hover:border-black/25 hover:shadow-md transition-[border-color,box-shadow] duration-200 cursor-pointer group"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-[#F7F7F5] border border-black/[0.06] flex items-center justify-center text-[#C85A32] shrink-0">
                    <Code2 className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-[15px] font-semibold text-[#111317]">DSA Coding sprint</div>
                    <div className="text-xs text-[#686762] mt-0.5">C++ / Java / Python sandbox</div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#C85A32] transition-transform duration-200 group-hover:translate-x-1 shrink-0" />
              </button>
            </div>
          </div>
        </section>

        {/* Stats + Recent Activity */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
            <div className="kora-card p-6 flex items-start justify-between">
              <div>
                <div className="text-xs font-medium text-[#686762]">Interviews taken</div>
                <div className="font-serif-editorial text-4xl font-bold text-[#111317] mt-2">
                  <AnimatedNumber value={stats.interviewsTaken} />
                </div>
              </div>
              <div className="w-9 h-9 rounded-xl bg-[#F7F7F5] flex items-center justify-center text-[#686762]">
                <Mic className="w-4 h-4" />
              </div>
            </div>

            <div className="kora-card p-6 flex items-start justify-between">
              <div>
                <div className="text-xs font-medium text-[#686762]">Best score</div>
                <div className="font-serif-editorial text-4xl font-bold text-[#111317] mt-2">
                  <AnimatedNumber value={stats.bestScore} />
                </div>
                {averageScore !== null && (
                  <div className="text-[11px] text-[#686762] mt-1">
                    Avg across drives: <strong className="text-[#111317]">{averageScore}</strong>
                  </div>
                )}
              </div>
              <div className="w-9 h-9 rounded-xl bg-[#F7F7F5] flex items-center justify-center text-[#C85A32]">
                <Award className="w-4 h-4" />
              </div>
            </div>
          </div>

          <div className="lg:col-span-8 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="font-serif-editorial text-2xl font-bold text-[#111317]">
                  Recent activity
                </h2>
                {attempts.length > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white border border-black/8 text-[11px] text-[#686762]">
                    <TrendingUp className="w-3 h-3 text-[#C85A32]" />
                    {attempts.length} total
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => navigate('/profile')}
                className="text-xs font-medium text-[#686762] hover:text-[#111317] underline underline-offset-4 cursor-pointer"
              >
                View all
              </button>
            </div>

            {loading ? (
              <div className="kora-card p-8 text-sm text-[#686762]">Loading your activity...</div>
            ) : attempts.length === 0 ? (
              <div className="kora-card p-8 text-center space-y-2">
                <div className="font-serif-editorial text-xl font-semibold text-[#111317]">
                  No completed drives yet
                </div>
                <p className="text-sm text-[#686762] max-w-md mx-auto">
                  Start a Full Placement Drive or jump into a Direct AI Interview to record your first scorecard.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {attempts.slice(0, 4).map((att) => (
                  <button
                    key={att._id}
                    type="button"
                    onClick={() => navigate(`/profile?attempt=${att._id}`)}
                    className="kora-card w-full p-5 sm:p-6 flex items-center justify-between text-left hover:border-black/25 hover:shadow-sm transition-[border-color,box-shadow] duration-150 cursor-pointer group"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[#111317] group-hover:text-[#C85A32] transition-colors">
                          {att.label || att.mode}
                        </span>
                        {att.emailSent && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-[#E7F3EC] text-[#1E6B43]">
                            <CheckCircle2 className="w-3 h-3" />
                            Sent
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#686762]">
                        {formatDate(att.createdAt)} · {att.rounds?.filter((r) => !r.skipped).length || 0} round(s) counted
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="font-serif-editorial text-2xl sm:text-3xl font-bold text-[#111317]">
                        {att.overallScore}
                      </div>
                      <ArrowRight className="w-4 h-4 text-[#686762] opacity-0 group-hover:opacity-100 transition-opacity" />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Practice Sprint Configurator Modal */}
      <AnimatePresence>
        {sprintModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              className="kora-card w-full max-w-md p-6 sm:p-7 space-y-5 shadow-2xl"
            >
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#C85A32]">
                    PRACTICE SPRINT
                  </div>
                  <h3 className="font-serif-editorial text-2xl font-bold mt-1">{sprintModal.title}</h3>
                  <p className="text-xs text-[#686762] mt-1">{sprintModal.subtitle}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSprintModal(null)}
                  className="p-1.5 rounded-full hover:bg-black/5 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-[#111317]">Difficulty</label>
                <div className="grid grid-cols-3 gap-2">
                  {['Easy', 'Medium', 'Hard'].map((diff) => (
                    <button
                      key={diff}
                      type="button"
                      onClick={() => setSprintDifficulty(diff)}
                      className={`py-2.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                        sprintDifficulty === diff
                          ? 'bg-[#111317] text-[#F7F7F5] border-[#111317]'
                          : 'bg-[#FAFAF8] text-[#111317] border-black/10 hover:border-black/25'
                      }`}
                    >
                      {diff}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-[#111317]">
                  {sprintModal.roundKey === 'dsa' ? 'Number of problems' : 'Number of questions'}
                </label>
                <div className="flex flex-wrap gap-2">
                  {sprintModal.countOptions.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setSprintCount(c)}
                      className={`px-4 py-2 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                        sprintCount === c
                          ? 'bg-[#C85A32] text-white border-[#C85A32]'
                          : 'bg-[#FAFAF8] text-[#111317] border-black/10 hover:border-black/25'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={launchPracticeSprint}
                className="w-full py-3.5 rounded-full bg-[#111317] text-[#F7F7F5] text-sm font-medium hover:bg-[#1E222A] transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Begin {sprintDifficulty} sprint</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
