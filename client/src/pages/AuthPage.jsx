import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import gsap from 'gsap';
import { ArrowLeft, Loader2, CheckCircle2, Mail } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { apiFetch } from '../utils/api';
import { useAuth } from '../context/AuthContext';

export default function AuthPage() {
  const { user, loginSuccess } = useAuth();
  const navigate = useNavigate();
  const heroRef = useRef(null);

  const [mode, setMode] = useState('signup'); // 'signup' | 'login'
  const [step, setStep] = useState('form'); // 'form' | 'otp'
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    course: 'B.Tech',
    branch: 'Computer Science',
    graduationYear: '2027',
    otpCode: '',
  });

  useEffect(() => {
    if (user) {
      navigate('/overview', { replace: true });
    }
  }, [user, navigate]);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.auth-reveal', {
        y: 22,
        opacity: 0,
        duration: 0.7,
        stagger: 0.08,
        ease: 'power3.out',
      });
    }, heroRef);
    return () => ctx.revert();
  }, []);

  const updateField = (key) => (e) => {
    setError('');
    setForm((prev) => ({ ...prev, [key]: e.target.value }));
  };

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setStep('form');
    setError('');
    setInfo('');
  };

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!form.fullName.trim() || !form.email.trim() || form.password.length < 6) {
      setError('Enter your full name, valid email, and a password of at least 6 characters.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch('/auth/send-otp', {
        method: 'POST',
        body: JSON.stringify({
          email: form.email.trim(),
          fullName: form.fullName.trim(),
        }),
      });
      setInfo(res.message || 'Verification code sent to your inbox.');
      if (res.devOtp) {
        setForm((prev) => ({ ...prev, otpCode: res.devOtp }));
        setInfo(`Your verification code: ${res.devOtp} — it's pre-filled below.`);
      }
      setStep('otp');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifySignup = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.otpCode.trim()) {
      setError('Enter the 6-digit verification code from your email.');
      return;
    }
    setLoading(true);
    try {
      const data = await apiFetch('/auth/verify-signup', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      loginSuccess(data.token, data.user);
      navigate('/overview');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.email.trim() || !form.password) {
      setError('Please enter both email and password.');
      return;
    }
    setLoading(true);
    try {
      const data = await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: form.email.trim(),
          password: form.password,
        }),
      });
      loginSuccess(data.token, data.user);
      navigate('/overview');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#111317] flex flex-col">
      <Navbar minimalAuthMode={mode} onSwitchAuthMode={switchMode} />

      <main
        ref={heroRef}
        className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center"
      >
        {/* Left editorial hero */}
        <div className="lg:col-span-6 space-y-5">
          <div className="auth-reveal text-[11px] font-semibold tracking-[0.16em] uppercase text-[#C85A32]">
            CAMPUS RECRUITMENT, REHEARSED
          </div>
          <h1 className="auth-reveal font-serif-editorial text-5xl sm:text-6xl font-bold tracking-tight text-[#111317] leading-[1.04]">
            {mode === 'signup' ? 'Start with Kora.' : 'Welcome back.'}
          </h1>
          <p className="auth-reveal text-base sm:text-[17px] text-[#686762] leading-relaxed max-w-md">
            Assessments, live coding and a voice-only AI interview, all in one calm place.
          </p>

          <div className="auth-reveal pt-3 flex flex-wrap gap-3 text-xs text-[#686762]">
            <span className="px-3.5 py-1.5 rounded-full bg-white border border-black/8">
              Zero-repeat question engine
            </span>
            <span className="px-3.5 py-1.5 rounded-full bg-white border border-black/8">
              Live C++ / Java / Python / SQL
            </span>
            <span className="px-3.5 py-1.5 rounded-full bg-white border border-black/8">
              Verified email scorecards
            </span>
          </div>
        </div>

        {/* Right Auth Card */}
        <div className="lg:col-span-6 flex justify-center lg:justify-end">
          <motion.div
            layout
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
            className="kora-card w-full max-w-[460px] p-7 sm:p-9"
          >
            <AnimatePresence mode="wait">
              {mode === 'signup' && step === 'form' && (
                <motion.form
                  key="signup-form"
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  transition={{ duration: 0.22 }}
                  onSubmit={handleSendOtp}
                  className="space-y-4"
                >
                  <h2 className="font-serif-editorial text-2xl sm:text-[26px] font-bold text-[#111317] mb-5">
                    Create account
                  </h2>

                  {error && (
                    <div className="p-3 rounded-xl bg-[#C85A32]/10 border border-[#C85A32]/25 text-xs text-[#9E3F1D] font-medium">
                      {error}
                    </div>
                  )}

                  <input
                    type="text"
                    placeholder="Full name"
                    value={form.fullName}
                    onChange={updateField('fullName')}
                    className="w-full px-4 py-3 rounded-xl bg-[#FAFAF8] border border-black/10 text-sm focus:outline-none focus:border-[#111317] transition-colors"
                    required
                  />

                  <input
                    type="email"
                    placeholder="Email ID"
                    value={form.email}
                    onChange={updateField('email')}
                    className="w-full px-4 py-3 rounded-xl bg-[#FAFAF8] border border-black/10 text-sm focus:outline-none focus:border-[#111317] transition-colors"
                    required
                  />

                  <input
                    type="password"
                    placeholder="Password (min. 6 characters)"
                    value={form.password}
                    onChange={updateField('password')}
                    className="w-full px-4 py-3 rounded-xl bg-[#FAFAF8] border border-black/10 text-sm focus:outline-none focus:border-[#111317] transition-colors"
                    required
                  />

                  <div className="grid grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      placeholder="Course"
                      value={form.course}
                      onChange={updateField('course')}
                      className="w-full px-3.5 py-3 rounded-xl bg-[#FAFAF8] border border-black/10 text-sm focus:outline-none focus:border-[#111317]"
                    />
                    <input
                      type="text"
                      placeholder="Branch"
                      value={form.branch}
                      onChange={updateField('branch')}
                      className="w-full px-3.5 py-3 rounded-xl bg-[#FAFAF8] border border-black/10 text-sm focus:outline-none focus:border-[#111317]"
                    />
                    <input
                      type="text"
                      placeholder="Grad. year"
                      value={form.graduationYear}
                      onChange={updateField('graduationYear')}
                      className="w-full px-3.5 py-3 rounded-xl bg-[#FAFAF8] border border-black/10 text-sm focus:outline-none focus:border-[#111317]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full mt-2 py-3.5 rounded-full bg-[#111317] text-[#F7F7F5] text-sm font-medium hover:bg-[#1E222A] transition-colors disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>Send verification code</span>
                  </button>

                  <p className="text-center text-xs text-[#686762] pt-2">
                    Have an account?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="font-semibold text-[#111317] underline underline-offset-4 cursor-pointer"
                    >
                      Log in
                    </button>
                  </p>
                </motion.form>
              )}

              {mode === 'signup' && step === 'otp' && (
                <motion.form
                  key="signup-otp"
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  transition={{ duration: 0.22 }}
                  onSubmit={handleVerifySignup}
                  className="space-y-4"
                >
                  <button
                    type="button"
                    onClick={() => setStep('form')}
                    className="inline-flex items-center gap-1.5 text-xs text-[#686762] hover:text-[#111317] cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Edit details
                  </button>

                  <h2 className="font-serif-editorial text-2xl font-bold text-[#111317]">
                    Check your inbox
                  </h2>

                  {info && (
                    <div className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                      info.includes('OTP:') || info.includes('pre-filled')
                        ? 'bg-[#FFF8E6] border-[#D4933E]/40 text-[#8F5C16]'
                        : 'bg-[#E7F3EC] border-[#1E6B43]/20 text-[#1E6B43]'
                    }`}>
                      <Mail className="w-4 h-4 shrink-0 mt-0.5" />
                      <span className="font-medium">{info}</span>
                    </div>
                  )}
                  {error && (
                    <div className="p-3 rounded-xl bg-[#C85A32]/10 border border-[#C85A32]/25 text-xs text-[#9E3F1D] font-medium">
                      {error}
                    </div>
                  )}

                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="Enter 6-digit OTP"
                    value={form.otpCode}
                    onChange={updateField('otpCode')}
                    className="w-full px-4 py-3.5 rounded-xl bg-[#FAFAF8] border border-black/15 text-center font-mono-code text-xl tracking-[0.3em] focus:outline-none focus:border-[#111317]"
                    required
                  />

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3.5 rounded-full bg-[#111317] text-[#F7F7F5] text-sm font-medium hover:bg-[#1E222A] transition-colors disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                    <span>Verify & create account</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSendOtp}
                    disabled={loading}
                    className="w-full text-center text-xs text-[#686762] hover:text-[#111317] py-1 cursor-pointer"
                  >
                    Resend verification code
                  </button>
                </motion.form>
              )}

              {mode === 'login' && (
                <motion.form
                  key="login-form"
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  transition={{ duration: 0.22 }}
                  onSubmit={handleLogin}
                  className="space-y-4"
                >
                  <h2 className="font-serif-editorial text-2xl sm:text-[26px] font-bold text-[#111317] mb-5">
                    Log in to Kora
                  </h2>

                  {error && (
                    <div className="p-3 rounded-xl bg-[#C85A32]/10 border border-[#C85A32]/25 text-xs text-[#9E3F1D] font-medium">
                      {error}
                    </div>
                  )}

                  <input
                    type="email"
                    placeholder="Email ID"
                    value={form.email}
                    onChange={updateField('email')}
                    className="w-full px-4 py-3 rounded-xl bg-[#FAFAF8] border border-black/10 text-sm focus:outline-none focus:border-[#111317] transition-colors"
                    required
                  />

                  <input
                    type="password"
                    placeholder="Password"
                    value={form.password}
                    onChange={updateField('password')}
                    className="w-full px-4 py-3 rounded-xl bg-[#FAFAF8] border border-black/10 text-sm focus:outline-none focus:border-[#111317] transition-colors"
                    required
                  />

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full mt-2 py-3.5 rounded-full bg-[#111317] text-[#F7F7F5] text-sm font-medium hover:bg-[#1E222A] transition-colors disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>Log in</span>
                  </button>

                  <p className="text-center text-xs text-[#686762] pt-2">
                    New to Kora?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('signup')}
                      className="font-semibold text-[#111317] underline underline-offset-4 cursor-pointer"
                    >
                      Create an account
                    </button>
                  </p>
                </motion.form>
              )}
            </AnimatePresence>
          </motion.div>
        </div>
      </main>
    </div>
  );
}
