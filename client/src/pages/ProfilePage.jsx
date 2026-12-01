import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Check, CheckCircle2, Loader2, Printer, Target } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../utils/api';

export default function ProfilePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [attempts, setAttempts] = useState([]);
  const [selectedAttempt, setSelectedAttempt] = useState(null);
  const [loading, setLoading] = useState(true);

  const requestedAttemptId = searchParams.get('attempt');

  useEffect(() => {
    let active = true;
    apiFetch('/attempts')
      .then((res) => {
        if (!active) return;
        const list = res.attempts || [];
        setAttempts(list);
        if (requestedAttemptId) {
          const match = list.find((a) => a._id === requestedAttemptId);
          setSelectedAttempt(match || list[0] || null);
        } else {
          setSelectedAttempt(list[0] || null);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [requestedAttemptId]);

  const initial = (user?.fullName || 'K').trim().charAt(0).toUpperCase();

  const formatDate = (iso) => {
    if (!iso) return '';
    return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
  };

  const attemptedRounds = (selectedAttempt?.rounds || []).filter((r) => !r.skipped && r.score !== null);

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#111317] pb-24">
      <Navbar />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-10 sm:pt-14 space-y-10">
        <button
          type="button"
          onClick={() => navigate('/overview')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#686762] hover:text-[#111317] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to overview
        </button>

        {/* Identity Card */}
        <section className="kora-card p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#111317] text-[#F7F7F5] font-serif-editorial text-2xl font-bold flex items-center justify-center shrink-0">
              {initial}
            </div>
            <div>
              <h1 className="font-serif-editorial text-2xl sm:text-3xl font-bold text-[#111317]">
                {user?.fullName}
              </h1>
              <div className="text-xs sm:text-sm text-[#686762] mt-0.5">{user?.email}</div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-6 sm:gap-10 text-left md:text-right">
            <div>
              <div className="text-[11px] text-[#686762]">Course</div>
              <div className="text-xs sm:text-sm font-semibold text-[#111317] mt-0.5">
                {user?.course || 'B.Tech'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#686762]">Branch</div>
              <div className="text-xs sm:text-sm font-semibold text-[#111317] mt-0.5">
                {user?.branch || 'Computer Science'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#686762]">Grad.</div>
              <div className="text-xs sm:text-sm font-semibold text-[#111317] mt-0.5">
                {user?.graduationYear || '2027'}
              </div>
            </div>
          </div>
        </section>

        {loading ? (
          <div className="kora-card p-10 flex items-center justify-center gap-3 text-sm text-[#686762]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading your scorecards...</span>
          </div>
        ) : selectedAttempt ? (
          <motion.section
            key={selectedAttempt._id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="space-y-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif-editorial text-2xl sm:text-3xl font-bold text-[#111317]">
                  Your Kora scorecard
                </h2>
                <span className="text-xs text-[#686762]">
                  {selectedAttempt.label || selectedAttempt.mode} · {formatDate(selectedAttempt.createdAt)}
                </span>
              </div>

              <button
                type="button"
                onClick={() => window.print()}
                className="print:hidden inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-black/10 text-xs font-medium text-[#111317] hover:border-black/25 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print scorecard</span>
              </button>
            </div>

            {/* Overall Score + Breakdown */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
              <div className="md:col-span-4 kora-card-dark p-7 flex flex-col justify-between min-h-[190px]">
                <div className="text-[11px] font-semibold tracking-[0.14em] uppercase text-white/55">
                  OVERALL · {attemptedRounds.length} ROUND{attemptedRounds.length === 1 ? '' : 'S'} COUNTED
                </div>
                <div className="font-serif-editorial text-6xl font-bold text-white leading-none pt-4">
                  {selectedAttempt.overallScore}
                </div>
              </div>

              <div className="md:col-span-8 kora-card p-6 sm:p-7 flex flex-col justify-between space-y-5">
                <div className="space-y-4">
                  <div className="text-sm font-semibold text-[#111317]">Score breakdown</div>

                  {attemptedRounds.map((r, idx) => (
                    <div key={idx} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs sm:text-sm">
                        <span className="text-[#52524E]">
                          {r.roundName}
                          {r.difficulty ? ` - ${r.difficulty}` : ''}
                        </span>
                        <span className="font-semibold text-[#111317]">{r.score}</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[#ECEBE6] overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.max(4, Math.min(100, r.score || 0))}%` }}
                          transition={{ duration: 0.7, ease: 'easeOut' }}
                          className="h-full rounded-full bg-[#C85A32]"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="text-[11px] text-[#686762]">
                  Skipped rounds are hidden and not counted.
                </div>
              </div>
            </div>

            {/* Strengths & Areas to Improve */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="kora-card p-6 space-y-3.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#111317]">
                  <CheckCircle2 className="w-4 h-4 text-[#1E6B43]" />
                  <span>Strengths</span>
                </div>
                <ul className="space-y-2.5 text-xs sm:text-sm text-[#52524E]">
                  {(selectedAttempt.aiReview?.strengths || []).map((s, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#1E6B43] mt-1.5 shrink-0" />
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="kora-card p-6 space-y-3.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#111317]">
                  <Target className="w-4 h-4 text-[#C85A32]" />
                  <span>Areas to improve</span>
                </div>
                <ul className="space-y-2.5 text-xs sm:text-sm text-[#52524E]">
                  {(selectedAttempt.aiReview?.areasToImprove || []).map((s, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#C85A32] mt-1.5 shrink-0" />
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Communication & Technical Depth */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="kora-card p-6 space-y-3">
                <div className="text-xs font-medium text-[#686762]">Communication</div>
                <div className="flex items-baseline gap-1">
                  <span className="font-serif-editorial text-3xl sm:text-4xl font-bold text-[#111317]">
                    {Number(selectedAttempt.aiReview?.communicationRating || 0).toFixed(1)}
                  </span>
                  <span className="text-xs text-[#686762]">/ 5</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#ECEBE6] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#111317]"
                    style={{
                      width: `${Math.min(100, (Number(selectedAttempt.aiReview?.communicationRating || 0) / 5) * 100)}%`,
                    }}
                  />
                </div>
              </div>

              <div className="kora-card p-6 space-y-3">
                <div className="text-xs font-medium text-[#686762]">Technical depth</div>
                <div className="flex items-baseline gap-1">
                  <span className="font-serif-editorial text-3xl sm:text-4xl font-bold text-[#111317]">
                    {Number(selectedAttempt.aiReview?.technicalDepthRating || 0).toFixed(1)}
                  </span>
                  <span className="text-xs text-[#686762]">/ 5</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#ECEBE6] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#C85A32]"
                    style={{
                      width: `${Math.min(100, (Number(selectedAttempt.aiReview?.technicalDepthRating || 0) / 5) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            </div>

            {selectedAttempt.aiReview?.codeReviewNotes && (
              <div className="kora-card p-5 text-xs sm:text-sm text-[#52524E]">
                <span className="font-semibold text-[#111317]">Code & SQL notes: </span>
                {selectedAttempt.aiReview.codeReviewNotes}
              </div>
            )}

            {/* Email Confirmation Badge */}
            {selectedAttempt.emailSent && (
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#E7F3EC] text-[#1E6B43] text-xs font-medium">
                <Check className="w-3.5 h-3.5" />
                <span>Kora scorecard sent to {user?.email}</span>
              </div>
            )}
          </motion.section>
        ) : (
          <section className="kora-card p-10 text-center space-y-3">
            <h2 className="font-serif-editorial text-2xl font-bold text-[#111317]">
              No scorecard generated yet
            </h2>
            <p className="text-sm text-[#686762] max-w-md mx-auto">
              Complete a Full Placement Drive, Practice Sprint, or Direct AI Interview to receive your full AI review and email scorecard.
            </p>
            <button
              type="button"
              onClick={() => navigate('/drive')}
              className="mt-2 px-6 py-2.5 rounded-full bg-[#111317] text-[#F7F7F5] text-xs font-medium cursor-pointer"
            >
              Configure a Placement Drive
            </button>
          </section>
        )}

        {/* Attempt History */}
        <section className="space-y-4">
          <h2 className="font-serif-editorial text-2xl sm:text-3xl font-bold text-[#111317]">
            Attempt history
          </h2>

          {attempts.length === 0 ? (
            <div className="kora-card p-6 text-sm text-[#686762]">
              Your completed attempts will appear here.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {attempts.map((att) => {
                const isSelected = selectedAttempt?._id === att._id;
                return (
                  <button
                    key={att._id}
                    type="button"
                    onClick={() => {
                      setSelectedAttempt(att);
                      setSearchParams({ attempt: att._id });
                      window.scrollTo({ top: 180, behavior: 'smooth' });
                    }}
                    className={`kora-card p-5 sm:p-6 flex items-center justify-between text-left transition-all cursor-pointer ${
                      isSelected ? 'ring-1 ring-[#111317] border-[#111317]' : 'hover:border-black/20'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-semibold text-[#111317]">
                        {att.label || att.mode}
                      </div>
                      <div className="text-xs text-[#686762] mt-1">
                        {formatDate(att.createdAt)}
                        {att.emailSent ? ' · report sent' : ''}
                      </div>
                    </div>
                    <div className="font-serif-editorial text-2xl sm:text-3xl font-bold text-[#111317]">
                      {att.overallScore}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
