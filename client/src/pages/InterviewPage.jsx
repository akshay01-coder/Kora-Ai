import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Code2,
  Hand,
  Headphones,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  RotateCcw,
  Send,
  Upload,
  X,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { KoraLogo } from '../components/KoraLogo';
import { KoraInterviewer3D } from '../components/KoraInterviewer3D';
import { LiveCodeTerminal } from '../components/LiveCodeTerminal';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../utils/api';
import { advanceDriveOrFinish, getActiveDrive } from '../utils/driveFlow';

export default function InterviewPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isDriveMode = searchParams.get('mode') === 'drive';
  const { user, refreshUser } = useAuth();

  const [drive] = useState(() => (isDriveMode ? getActiveDrive() : null));
  const currentDriveConfig = drive?.roundsConfig?.[drive.currentRoundIndex];

  // Lobby states
  const [roomState, setRoomState] = useState('lobby'); // 'lobby' | 'live' | 'finishing'
  const [resumeLoading, setResumeLoading] = useState(false);
  const [resumeError, setResumeError] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(currentDriveConfig?.count || 20);
  const [cameraOk, setCameraOk] = useState(false);
  const [micOk, setMicOk] = useState(false);
  const [hardwareChecked, setHardwareChecked] = useState(false);
  const [customPhotoUrl, setCustomPhotoUrl] = useState('');

  // Live Studio states
  const [status, setStatus] = useState('thinking'); // 'speaking' | 'listening' | 'thinking'
  const [isMuted, setIsMuted] = useState(false);
  const [headphoneMode, setHeadphoneMode] = useState(false);
  const [hasSpokenDraft, setHasSpokenDraft] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [activeChallenge, setActiveChallenge] = useState(null);
  const [speechSupported, setSpeechSupported] = useState(true);
  const [fallbackInput, setFallbackInput] = useState('');

  const transcriptRef = useRef([]);
  const [turnCount, setTurnCount] = useState(0);
  const lastSpokenRef = useRef('');
  const localStreamRef = useRef(null);
  const lobbyVideoRef = useRef(null);
  const pipVideoRef = useRef(null);
  const recognitionRef = useRef(null);
  const silenceTimerRef = useRef(null);
  const restartTimerRef = useRef(null);
  const keepAliveTimerRef = useRef(null);
  const activeUtteranceRef = useRef(null);
  const speechGenIdRef = useRef(0);
  const isKoraSpeakingRef = useRef(false);
  const pendingUtteranceRef = useRef('');
  const latestInterimRef = useRef('');
  const wasInterruptedRef = useRef(false);
  const isSendingRef = useRef(false);
  const isMutedRef = useRef(false);
  const headphoneModeRef = useRef(false);
  const roomStateRef = useRef('lobby');
  const elapsedRef = useRef(0);
  const durationRef = useRef(durationMinutes);
  const activeChallengeRef = useRef(null);
  const voicesRef = useRef([]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    headphoneModeRef.current = headphoneMode;
  }, [headphoneMode]);

  useEffect(() => {
    roomStateRef.current = roomState;
  }, [roomState]);

  useEffect(() => {
    elapsedRef.current = elapsedSeconds;
  }, [elapsedSeconds]);

  useEffect(() => {
    durationRef.current = durationMinutes;
  }, [durationMinutes]);

  useEffect(() => {
    activeChallengeRef.current = activeChallenge;
  }, [activeChallenge]);

  // Attach video stream to whichever video element is mounted
  useEffect(() => {
    if (localStreamRef.current) {
      if (roomState === 'lobby' && lobbyVideoRef.current) {
        lobbyVideoRef.current.srcObject = localStreamRef.current;
      } else if (roomState === 'live' && pipVideoRef.current) {
        pipVideoRef.current.srcObject = localStreamRef.current;
      }
    }
  }, [roomState, hardwareChecked]);

  // Preload SpeechSynthesis voices so voice selection is ready immediately
  useEffect(() => {
    if (!('speechSynthesis' in window)) return undefined;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      if (list.length) voicesRef.current = list;
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, []);

  // Cleanup camera/mic/speech on unmount
  useEffect(() => {
    return () => {
      speechGenIdRef.current += 1;
      isKoraSpeakingRef.current = false;
      window.speechSynthesis?.cancel();
      try {
        recognitionRef.current?.abort?.();
        recognitionRef.current?.stop();
      } catch { }
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
      if (keepAliveTimerRef.current) clearInterval(keepAliveTimerRef.current);
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Live timer
  useEffect(() => {
    if (roomState !== 'live') return undefined;
    const timer = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [roomState]);

  const pickBestVoice = () => {
    const voices = voicesRef.current.length
      ? voicesRef.current
      : window.speechSynthesis?.getVoices() || [];
    return (
      voices.find(
        (v) =>
          /en/i.test(v.lang) &&
          /(natural|neural|online|google us english|google uk english|aria|jenny|samantha|daniel|libby)/i.test(v.name)
      ) ||
      voices.find((v) => /en[-_](US|GB|IN|AU)/i.test(v.lang)) ||
      voices.find((v) => /en/i.test(v.lang)) ||
      voices[0] ||
      null
    );
  };

  const sanitizeForSpeech = (raw) =>
    String(raw || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/[*_`#>~]/g, '')
      .replace(/[—–]/g, ', ')
      .replace(/\s+/g, ' ')
      .trim();

  const splitIntoSentences = (text) => {
    const cleaned = sanitizeForSpeech(text);
    if (!cleaned) return [];
    const parts = cleaned.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g) || [cleaned];
    // Merge very short fragments so cadence feels fluid, while keeping each chunk < 180 chars
    const chunks = [];
    for (const part of parts) {
      const p = part.trim();
      if (!p) continue;
      if (chunks.length > 0 && chunks[chunks.length - 1].length + p.length < 150) {
        chunks[chunks.length - 1] = `${chunks[chunks.length - 1]} ${p}`;
      } else {
        chunks.push(p);
      }
    }
    return chunks;
  };

  const stopRecognitionSafely = useCallback(() => {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    try {
      recognitionRef.current?.stop();
    } catch { }
  }, []);

  const resumeRecognitionSafely = useCallback(() => {
    if (
      roomStateRef.current !== 'live' ||
      isMutedRef.current ||
      isSendingRef.current ||
      (isKoraSpeakingRef.current && !headphoneModeRef.current)
    ) {
      return;
    }
    if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
    restartTimerRef.current = setTimeout(() => {
      if (
        roomStateRef.current === 'live' &&
        !isMutedRef.current &&
        !isSendingRef.current &&
        (!isKoraSpeakingRef.current || headphoneModeRef.current)
      ) {
        try {
          recognitionRef.current?.start();
        } catch { }
      }
    }, 150);
  }, []);

  const speakText = useCallback(
    (text, onComplete) => {
      const cleaned = sanitizeForSpeech(text);
      if (!cleaned) {
        onComplete?.();
        return;
      }
      lastSpokenRef.current = cleaned;

      if (!('speechSynthesis' in window)) {
        setStatus('listening');
        onComplete?.();
        return;
      }

      const genId = ++speechGenIdRef.current;
      if (keepAliveTimerRef.current) {
        clearInterval(keepAliveTimerRef.current);
        keepAliveTimerRef.current = null;
      }

      window.speechSynthesis.cancel();
      isKoraSpeakingRef.current = true;
      setStatus('speaking');

      // Pause recognition while Kora speaks unless user enabled Headphone Barge-In mode
      if (!headphoneModeRef.current) {
        stopRecognitionSafely();
      }

      const sentences = splitIntoSentences(cleaned);
      const voice = pickBestVoice();

      // Chrome 15-second TTS pause prevention keep-alive
      keepAliveTimerRef.current = setInterval(() => {
        if (speechGenIdRef.current !== genId) {
          clearInterval(keepAliveTimerRef.current);
          keepAliveTimerRef.current = null;
          return;
        }
        if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
          window.speechSynthesis.pause();
          window.speechSynthesis.resume();
        }
      }, 5000);

      let idx = 0;

      const finishSpeaking = () => {
        if (speechGenIdRef.current !== genId) return;
        if (keepAliveTimerRef.current) {
          clearInterval(keepAliveTimerRef.current);
          keepAliveTimerRef.current = null;
        }
        activeUtteranceRef.current = null;
        isKoraSpeakingRef.current = false;
        if (roomStateRef.current === 'live') {
          setStatus('listening');
          resumeRecognitionSafely();
        }
        onComplete?.();
      };

      const speakNext = () => {
        if (speechGenIdRef.current !== genId || roomStateRef.current !== 'live') {
          return;
        }
        if (idx >= sentences.length) {
          finishSpeaking();
          return;
        }

        const utter = new SpeechSynthesisUtterance(sentences[idx]);
        activeUtteranceRef.current = utter; // Hold strong ref to prevent Chrome GC cutoff
        if (voice) utter.voice = voice;
        utter.rate = 0.99;
        utter.pitch = 1.0;

        utter.onend = () => {
          if (speechGenIdRef.current !== genId) return;
          idx += 1;
          speakNext();
        };

        utter.onerror = (ev) => {
          if (speechGenIdRef.current !== genId) return;
          // Ignore intentional 'interrupted'/'canceled' errors
          if (ev?.error === 'interrupted' || ev?.error === 'canceled') return;
          idx += 1;
          speakNext();
        };

        window.speechSynthesis.speak(utter);
      };

      // Tiny 60ms delay after cancel() avoids Chrome dropping the very first syllable
      setTimeout(() => {
        if (speechGenIdRef.current === genId) {
          speakNext();
        }
      }, 60);
    },
    [stopRecognitionSafely, resumeRecognitionSafely]
  );

  const sendCandidateTurn = useCallback(
    async (text, interrupted = false) => {
      const cleaned = (text || '').trim();
      if (!cleaned || isSendingRef.current || roomStateRef.current !== 'live') return;

      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }
      pendingUtteranceRef.current = '';
      latestInterimRef.current = '';
      setHasSpokenDraft(false);

      isSendingRef.current = true;
      setStatus('thinking');

      const nextHistory = [
        ...transcriptRef.current,
        { role: 'candidate', text: cleaned, timestamp: new Date().toISOString() },
      ];
      transcriptRef.current = nextHistory;
      setTurnCount((c) => c + 1);

      try {
        const res = await apiFetch('/interview/turn', {
          method: 'POST',
          body: JSON.stringify({
            conversationHistory: nextHistory,
            userMessage: cleaned,
            wasInterrupted: interrupted,
            elapsedSeconds: elapsedRef.current,
            targetDurationMinutes: durationRef.current,
            activeChallenge: activeChallengeRef.current,
          }),
        });

        const koraMsg = {
          role: 'kora',
          text: res.replyText,
          timestamp: new Date().toISOString(),
        };
        transcriptRef.current = [...transcriptRef.current, koraMsg];

        if (res.codingChallenge) {
          setActiveChallenge(res.codingChallenge);
          setTerminalOpen(true);
        }

        speakText(res.replyText, () => {
          if (res.shouldEndInterview && roomStateRef.current === 'live') {
            setTimeout(() => {
              if (roomStateRef.current === 'live') {
                endInterviewSession();
              }
            }, 600);
          }
        });
      } catch (err) {
        console.error('Turn error:', err);
        setStatus('listening');
        resumeRecognitionSafely();
      } finally {
        isSendingRef.current = false;
      }
    },
    [speakText, resumeRecognitionSafely]
  );

  const interruptKora = useCallback(() => {
    if (!isKoraSpeakingRef.current && !window.speechSynthesis?.speaking) return;
    speechGenIdRef.current += 1;
    if (keepAliveTimerRef.current) {
      clearInterval(keepAliveTimerRef.current);
      keepAliveTimerRef.current = null;
    }
    window.speechSynthesis?.cancel();
    activeUtteranceRef.current = null;
    isKoraSpeakingRef.current = false;
    wasInterruptedRef.current = true;
    setStatus('listening');
    resumeRecognitionSafely();
  }, [resumeRecognitionSafely]);

  const flushCandidateSpeech = useCallback(() => {
    const combined = `${pendingUtteranceRef.current} ${latestInterimRef.current}`.trim();
    if (!combined) return;
    const interrupted = wasInterruptedRef.current;
    pendingUtteranceRef.current = '';
    latestInterimRef.current = '';
    wasInterruptedRef.current = false;
    setHasSpokenDraft(false);
    sendCandidateTurn(combined, interrupted);
  }, [sendCandidateTurn]);

  // Start continuous SpeechRecognition with echo protection & natural pause handling
  const startSpeechRecognition = useCallback(() => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setSpeechSupported(false);
      return;
    }

    const rec = new SpeechRec();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'en-US';

    rec.onresult = (event) => {
      if (isMutedRef.current || roomStateRef.current !== 'live' || isSendingRef.current) return;

      // Never pick up Kora's speaker audio unless user explicitly enabled Headphone Barge-In
      if (isKoraSpeakingRef.current && !headphoneModeRef.current) {
        return;
      }

      let interim = '';
      let finalChunk = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        if (res.isFinal) {
          finalChunk += ' ' + res[0].transcript;
        } else {
          interim += ' ' + res[0].transcript;
        }
      }

      // In Headphone Mode, filter accidental short noise before cancelling Kora
      if (isKoraSpeakingRef.current && headphoneModeRef.current) {
        const spokenWords = `${finalChunk} ${interim}`
          .toLowerCase()
          .trim()
          .split(/\s+/)
          .filter(Boolean);
        const koraWords = new Set(
          lastSpokenRef.current
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, '')
            .split(/\s+/)
        );
        const novelWords = spokenWords.filter((w) => w.length > 2 && !koraWords.has(w));
        if (novelWords.length >= 3) {
          speechGenIdRef.current += 1;
          window.speechSynthesis?.cancel();
          isKoraSpeakingRef.current = false;
          wasInterruptedRef.current = true;
          setStatus('listening');
        } else {
          return;
        }
      }

      if (finalChunk.trim()) {
        pendingUtteranceRef.current = `${pendingUtteranceRef.current} ${finalChunk}`.trim();
      }
      latestInterimRef.current = interim.trim();

      const hasContent = Boolean(pendingUtteranceRef.current || latestInterimRef.current);
      setHasSpokenDraft(hasContent);

      // Reset silence timer on ANY speech activity (final OR interim) so Kora never cuts off mid-thought
      if (hasContent) {
        if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = setTimeout(() => {
          flushCandidateSpeech();
        }, 2300);
      }
    };

    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        setSpeechSupported(false);
      }
    };

    rec.onend = () => {
      resumeRecognitionSafely();
    };

    recognitionRef.current = rec;
    if (!isKoraSpeakingRef.current) {
      try {
        rec.start();
      } catch {
        setSpeechSupported(false);
      }
    }
  }, [flushCandidateSpeech, resumeRecognitionSafely]);

  // Spacebar shortcut to interrupt Kora smoothly (when not typing in code/input fields)
  useEffect(() => {
    if (roomState !== 'live') return undefined;
    const onKeyDown = (e) => {
      if (e.code !== 'Space') return;
      const tag = document.activeElement?.tagName;
      if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT') return;
      if (isKoraSpeakingRef.current) {
        e.preventDefault();
        interruptKora();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [roomState, interruptKora]);

  const handleResumeUpload = async (file) => {
    if (!file) return;
    setResumeError('');
    setResumeLoading(true);
    try {
      const fd = new FormData();
      fd.append('resume', file);
      await apiFetch('/interview/parse-resume', {
        method: 'POST',
        body: fd,
      });
      await refreshUser();
    } catch (err) {
      setResumeError(err.message);
    } finally {
      setResumeLoading(false);
    }
  };

  const handleGenerateProfileResume = async () => {
    setResumeError('');
    setResumeLoading(true);
    try {
      await apiFetch('/interview/generate-profile-resume', { method: 'POST' });
      await refreshUser();
    } catch (err) {
      setResumeError(err.message);
    } finally {
      setResumeLoading(false);
    }
  };

  const checkCameraAndMic = async () => {
    const audioConstraints = {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    };
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: audioConstraints });
      localStreamRef.current = stream;
      setCameraOk(stream.getVideoTracks().length > 0);
      setMicOk(stream.getAudioTracks().length > 0);
      setHardwareChecked(true);
      if (lobbyVideoRef.current) {
        lobbyVideoRef.current.srcObject = stream;
      }
    } catch {
      // Fallback: try audio-only if webcam missing
      try {
        const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
        localStreamRef.current = audioOnly;
        setCameraOk(false);
        setMicOk(true);
        setHardwareChecked(true);
      } catch {
        setCameraOk(false);
        setMicOk(false);
        setHardwareChecked(true);
      }
    }
  };

  const enterInterviewRoom = async () => {
    setRoomState('live');
    setElapsedSeconds(0);
    setStatus('thinking');
    transcriptRef.current = [];
    setTurnCount(0);

    startSpeechRecognition();

    try {
      const opening = await apiFetch('/interview/turn', {
        method: 'POST',
        body: JSON.stringify({
          conversationHistory: [],
          userMessage: '',
          elapsedSeconds: 0,
          targetDurationMinutes: durationMinutes,
        }),
      });

      transcriptRef.current = [
        { role: 'kora', text: opening.replyText, timestamp: new Date().toISOString() },
      ];
      if (opening.codingChallenge) {
        setActiveChallenge(opening.codingChallenge);
        setTerminalOpen(true);
      }
      speakText(opening.replyText);
    } catch (err) {
      const fallback = `Hello ${user?.fullName?.split(' ')[0] || 'there'}, I am Kora. Let us begin by diving into your strongest technical project.`;
      transcriptRef.current = [{ role: 'kora', text: fallback, timestamp: new Date().toISOString() }];
      speakText(fallback);
    }
  };

  const toggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    isMutedRef.current = nextMuted;
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !nextMuted;
      });
    }
    if (nextMuted) {
      stopRecognitionSafely();
    } else {
      resumeRecognitionSafely();
    }
  };

  const handleKoraReviewResponse = ({ replyText, codeSnapshot, language }) => {
    transcriptRef.current = [
      ...transcriptRef.current,
      {
        role: 'candidate',
        text: `Submitted ${language} implementation for review.`,
        codeSnapshot,
        language,
        timestamp: new Date().toISOString(),
      },
      {
        role: 'kora',
        text: replyText,
        timestamp: new Date().toISOString(),
      },
    ];
    speakText(replyText);
  };

  const endInterviewSession = async () => {
    setRoomState('finishing');
    roomStateRef.current = 'finishing';
    speechGenIdRef.current += 1;
    isKoraSpeakingRef.current = false;
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
    if (keepAliveTimerRef.current) clearInterval(keepAliveTimerRef.current);
    window.speechSynthesis?.cancel();
    stopRecognitionSafely();
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
    }

    const roundResult = {
      roundName: 'Kora AI Interview',
      roundKey: 'interview',
      difficulty: `${durationMinutes}m`,
      totalQuestions: Math.max(1, turnCount),
      attempted: turnCount,
      skipped: false,
      score: 0, // Computed by AI in /api/attempts/complete
      details: {
        durationSeconds: elapsedSeconds,
        transcript: transcriptRef.current,
      },
    };

    try {
      if (isDriveMode && drive) {
        await advanceDriveOrFinish(drive, roundResult, navigate);
      } else {
        const res = await apiFetch('/attempts/complete', {
          method: 'POST',
          body: JSON.stringify({
            mode: 'Direct Interview',
            label: 'Direct Interview',
            rounds: [roundResult],
            interviewTranscript: transcriptRef.current,
          }),
        });
        navigate(`/profile?attempt=${res.attempt._id}`, { replace: true });
      }
    } catch {
      navigate('/profile', { replace: true });
    }
  };

  const formatTimer = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // LOBBY SCREEN (Pages 8, 9, 16)
  if (roomState === 'lobby') {
    const parsedResume = user?.latestResume?.parsed;
    return (
      <div className="min-h-screen bg-[#F7F7F5] text-[#111317] pb-24">
        <Navbar />
        <main className="max-w-3xl mx-auto px-4 sm:px-6 pt-10 sm:pt-14 space-y-7">
          <button
            type="button"
            onClick={() => navigate(isDriveMode ? '/drive' : '/overview')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#686762] hover:text-[#111317] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {isDriveMode ? 'Back to drive' : 'Back to overview'}
          </button>

          <div className="space-y-2.5">
            <div className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#C85A32]">
              {isDriveMode
                ? `ROUND ${drive.currentRoundIndex + 1} OF ${drive.roundsConfig.length} · LOBBY`
                : 'DIRECT INTERVIEW · LOBBY'}
            </div>
            <h1 className="font-serif-editorial text-4xl sm:text-5xl font-bold text-[#111317]">
              Before we begin
            </h1>
            <p className="text-sm sm:text-[15px] text-[#686762] max-w-lg leading-relaxed">
              Kora, your AI interviewer, reads your resume and speaks every question. Nothing appears on screen — just listen and answer aloud.
            </p>
          </div>

          {/* PDF Resume Upload Dropzone */}
          <div className="space-y-2.5">
            <label className="block kora-card border-dashed border-2 border-black/12 hover:border-[#C85A32]/60 transition-colors p-8 sm:p-10 text-center cursor-pointer bg-[#FAFAF8]">
              <input
                type="file"
                accept="application/pdf"
                className="hidden"
                onChange={(e) => handleResumeUpload(e.target.files?.[0])}
              />
              {resumeLoading ? (
                <div className="flex flex-col items-center gap-2 text-sm text-[#686762]">
                  <Loader2 className="w-6 h-6 animate-spin text-[#C85A32]" />
                  <span>Parsing PDF resume with AI...</span>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2">
                  <Upload className="w-6 h-6 text-[#C85A32]" />
                  <div className="text-sm font-semibold text-[#111317]">
                    {user?.latestResume?.fileName
                      ? `Loaded: ${user.latestResume.fileName}`
                      : 'Drop your PDF resume here'}
                  </div>
                  <div className="text-xs text-[#686762]">
                    or click to browse · parsed & stored securely
                  </div>
                </div>
              )}
            </label>

            {resumeError && (
              <div className="text-xs text-[#9E3F1D] font-medium">{resumeError}</div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleGenerateProfileResume}
                disabled={resumeLoading}
                className="text-xs text-[#686762] hover:text-[#111317] underline underline-offset-4 cursor-pointer"
              >
                Use a sample resume tailored to my degree
              </button>

              {parsedResume && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E6B43]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {parsedResume.projects?.length || 0} project(s) extracted for cross-questioning
                </span>
              )}
            </div>
          </div>

          {/* Camera & Mic Hardware Check */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="kora-card p-5 space-y-3">
              <div className="flex items-center gap-2.5 text-xs text-[#686762]">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${!hardwareChecked ? 'border border-black/30' : cameraOk ? 'bg-[#1E6B43]' : 'bg-[#D4933E]'
                    }`}
                />
                <Camera className="w-4 h-4" />
                <span>
                  {!hardwareChecked
                    ? 'Camera unchecked'
                    : cameraOk
                      ? 'Camera ready'
                      : 'Camera unavailable (audio mode)'}
                </span>
              </div>
              <div className="flex items-center gap-2.5 text-xs text-[#686762]">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${!hardwareChecked ? 'border border-black/30' : micOk ? 'bg-[#1E6B43]' : 'bg-[#C85A32]'
                    }`}
                />
                <Mic className="w-4 h-4" />
                <span>
                  {!hardwareChecked
                    ? 'Microphone unchecked'
                    : micOk
                      ? 'Microphone ready'
                      : 'Microphone blocked — check permissions'}
                </span>
              </div>
              {cameraOk && (
                <video
                  ref={lobbyVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-24 rounded-xl object-cover bg-[#111317]"
                />
              )}
            </div>

            <div className="kora-card p-5 flex flex-col items-center justify-center gap-3 text-center">
              <button
                type="button"
                onClick={checkCameraAndMic}
                className="w-full py-2.5 px-4 rounded-full border border-black/15 text-xs font-medium text-[#111317] hover:bg-black/[0.03] transition-colors cursor-pointer"
              >
                Check camera and mic
              </button>

              <label className="text-xs text-[#686762] hover:text-[#111317] underline underline-offset-4 cursor-pointer">
                Use my own interviewer photo
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) setCustomPhotoUrl(URL.createObjectURL(f));
                  }}
                />
              </label>
            </div>
          </div>

          {/* Interview Depth Selector */}
          {!isDriveMode && (
            <div className="kora-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-semibold text-[#111317]">Session depth</span>
              <div className="flex gap-2">
                {[
                  { label: 'Quick 10 mins', val: 10 },
                  { label: 'Standard 20 mins', val: 20 },
                  { label: 'Deep 30 mins', val: 30 },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => setDurationMinutes(opt.val)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer ${durationMinutes === opt.val
                        ? 'bg-[#111317] text-[#F7F7F5]'
                        : 'bg-[#F7F7F5] text-[#52524E]'
                      }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={enterInterviewRoom}
            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#111317] text-[#F7F7F5] text-sm font-medium hover:bg-[#1E222A] transition-colors cursor-pointer"
          >
            <span>Enter interview room</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </main>
      </div>
    );
  }

  // FINISHING LOADER
  if (roomState === 'finishing') {
    return (
      <div className="h-screen bg-[#111317] text-[#F7F7F5] flex flex-col items-center justify-center gap-4 p-6 text-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#D4933E]" />
        <h2 className="font-serif-editorial text-3xl font-bold">Compiling your Kora scorecard...</h2>
        <p className="text-sm text-white/60 max-w-md">
          Evaluating your interview depth, technical accuracy, and sending your scorecard report.
        </p>
      </div>
    );
  }

  // FULL-SCREEN DARK STUDIO LIVE AI INTERVIEW ROOM (Page 17 + Split-Pane Code/SQL Terminal)
  const waveBars = [14, 24, 18, 32, 22, 28, 16, 26, 14];

  return (
    <div className="h-screen bg-[#111317] text-[#F7F7F5] flex flex-col overflow-hidden">
      {/* Studio Top Bar */}
      <header className="h-16 px-4 sm:px-6 flex items-center justify-between shrink-0 z-20">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={endInterviewSession}
            className="w-9 h-9 rounded-full bg-white/8 hover:bg-white/14 flex items-center justify-center cursor-pointer"
            title="Exit interview"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/8 border border-white/10 text-xs font-mono-code">
            <span className="w-2 h-2 rounded-full bg-[#E5484D] animate-pulse" />
            <span>{formatTimer(elapsedSeconds)}</span>
          </div>

          <button
            type="button"
            onClick={() => setHeadphoneMode((v) => !v)}
            title="Enable voice barge-in if you are wearing headphones"
            className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11px] font-medium transition-colors cursor-pointer ${
              headphoneMode
                ? 'bg-[#D4933E]/20 border-[#D4933E]/50 text-[#F5C57A]'
                : 'bg-white/6 border-white/10 text-white/65 hover:text-white'
            }`}
          >
            <Headphones className="w-3.5 h-3.5" />
            <span>{headphoneMode ? 'Headphone Barge-In: On' : 'Speaker Mode (Anti-Echo)'}</span>
          </button>
        </div>

        {/* Candidate Webcam PiP */}
        <div className="w-24 sm:w-32 h-16 sm:h-20 rounded-xl bg-[#191D24] border border-white/12 overflow-hidden relative flex items-center justify-center">
          {cameraOk ? (
            <video
              ref={pipVideoRef}
              autoPlay
              muted
              playsInline
              className="w-full h-full object-cover"
            />
          ) : (
            <Camera className="w-4 h-4 text-white/35" />
          )}
          <span className="absolute bottom-1 left-2 text-[10px] text-white/65">You</span>
        </div>
      </header>

      {/* Main Studio Area (Zero-Text Question Stage + Collapsible Side-by-Side Terminal) */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        {/* Left/Center Interviewer Stage */}
        <div
          className={`flex flex-col items-center justify-between py-4 px-4 transition-all duration-300 ${terminalOpen ? 'lg:w-[44%] h-[44%] lg:h-full' : 'w-full h-full'
            }`}
        >
          <div className="flex flex-col items-center gap-3 my-auto">
            {/* Pill badge */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/8 border border-white/10 text-xs text-white/85">
              <KoraLogo dark size="sm" />
              <span className="text-white/40">•</span>
              <span>Live Interviewer</span>
            </div>

            {/* 3D Human Interviewer Passport Frame */}
            <div
              className={`relative rounded-2xl overflow-hidden border transition-all duration-500 ${terminalOpen
                  ? 'w-48 h-60 sm:w-56 sm:h-72'
                  : 'w-56 h-72 sm:w-64 sm:h-80'
                } ${status === 'speaking'
                  ? 'border-[#D4933E]/80 shadow-[0_0_50px_rgba(212,147,62,0.22)]'
                  : 'border-white/15 shadow-[0_0_30px_rgba(0,0,0,0.4)]'
                }`}
            >
              <KoraInterviewer3D status={status} customPhotoUrl={customPhotoUrl} />
            </div>

            {/* Live Waveform Visualizer */}
            <div className="flex items-center gap-1.5 h-8 pt-1">
              {waveBars.map((baseH, idx) => (
                <motion.div
                  key={idx}
                  animate={{
                    height:
                      status === 'speaking'
                        ? [8, baseH, 10, baseH * 0.85, 8]
                        : status === 'listening' && !isMuted
                          ? [6, 12, 6]
                          : 6,
                  }}
                  transition={{
                    duration: status === 'speaking' ? 0.65 + (idx % 3) * 0.14 : 1.4,
                    repeat: Infinity,
                    ease: 'easeInOut',
                  }}
                  className={`w-1 rounded-full ${status === 'speaking'
                      ? 'bg-[#D4933E]'
                      : status === 'listening'
                        ? 'bg-white/60'
                        : 'bg-white/25'
                    }`}
                />
              ))}
            </div>

            {/* Status Pill (Zero text of questions) */}
            <div className="px-4 py-1 rounded-full bg-white/8 text-xs text-white/75">
              {isMuted
                ? 'Microphone muted'
                : status === 'speaking'
                  ? 'Speaking...'
                  : status === 'thinking'
                    ? 'Thinking...'
                    : 'Listening...'}
            </div>

            {/* Graceful text input fallback ONLY if browser lacks Web SpeechRecognition */}
            {!speechSupported && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!fallbackInput.trim()) return;
                  const val = fallbackInput;
                  setFallbackInput('');
                  sendCandidateTurn(val, false);
                }}
                className="flex items-center gap-2 w-full max-w-xs pt-1"
              >
                <input
                  type="text"
                  value={fallbackInput}
                  onChange={(e) => setFallbackInput(e.target.value)}
                  placeholder="Mic speech unavailable — type answer..."
                  className="flex-1 px-3 py-1.5 rounded-full bg-white/10 border border-white/15 text-xs text-white placeholder:text-white/40 focus:outline-none"
                />
                <button
                  type="submit"
                  className="p-2 rounded-full bg-[#C85A32] text-white cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            )}
          </div>

          {/* Bottom Studio Dock */}
          <div className="flex flex-wrap items-center justify-center gap-2 bg-[#1A1D24] border border-white/10 rounded-full px-3 py-2 shadow-xl">
            <button
              type="button"
              onClick={toggleMute}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium transition-colors cursor-pointer ${isMuted ? 'bg-[#C85A32] text-white' : 'hover:bg-white/10 text-white/85'
                }`}
            >
              {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              <span>{isMuted ? 'Unmute' : 'Mute'}</span>
            </button>

            {status === 'speaking' && (
              <button
                type="button"
                onClick={interruptKora}
                title="Interrupt Kora and speak immediately (or press Space)"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#D4933E]/20 hover:bg-[#D4933E]/30 text-[#F5C57A] text-xs font-medium cursor-pointer"
              >
                <Hand className="w-3.5 h-3.5" />
                <span>Interrupt</span>
              </button>
            )}

            {status === 'listening' && hasSpokenDraft && (
              <button
                type="button"
                onClick={flushCandidateSpeech}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#1E6B43] hover:bg-[#195A38] text-white text-xs font-medium cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Send answer</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => speakText(lastSpokenRef.current)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium hover:bg-white/10 text-white/85 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Repeat</span>
            </button>

            <button
              type="button"
              onClick={() => setTerminalOpen((o) => !o)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${terminalOpen
                  ? 'bg-[#D4933E] text-[#111317]'
                  : 'bg-[#F7F7F5] text-[#111317] hover:bg-white'
                }`}
            >
              {terminalOpen ? <X className="w-3.5 h-3.5" /> : <Code2 className="w-3.5 h-3.5" />}
              <span>{terminalOpen ? 'Hide Terminal' : 'Open Code Terminal'}</span>
            </button>

            <button
              type="button"
              onClick={endInterviewSession}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#D9383A] hover:bg-[#BE2B2D] text-white text-xs font-semibold cursor-pointer"
            >
              <PhoneOff className="w-3.5 h-3.5" />
              <span>End</span>
            </button>
          </div>
        </div>

        {/* Collapsible Side-by-Side DSA & SQL Code Terminal */}
        <AnimatePresence>
          {terminalOpen && (
            <motion.div
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 30 }}
              transition={{ duration: 0.24 }}
              className="lg:w-[56%] h-[56%] lg:h-full min-h-0"
            >
              <LiveCodeTerminal
                challenge={activeChallenge}
                conversationHistory={transcriptRef.current}
                onKoraReviewResponse={handleKoraReviewResponse}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

