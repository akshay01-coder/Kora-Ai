import express from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import Attempt from '../models/Attempt.js';
import { generateAIJSON } from '../services/aiService.js';
import { sendScorecardEmail } from '../services/brevoService.js';

const router = express.Router();

router.get('/', requireAuth, async (req, res) => {
  try {
    const attempts = await Attempt.find({ userId: req.user._id }).sort({ createdAt: -1 }).lean();

    const totalAttempts = attempts.length;
    const latestAttempt = attempts[0] || null;
    const bestScore = totalAttempts > 0 ? Math.max(...attempts.map((a) => a.overallScore || 0)) : null;

    // Count total interviews taken (Direct Interview or Full Drive where interview wasn't skipped)
    const interviewsTaken = attempts.filter(
      (a) =>
        a.mode === 'Direct Interview' ||
        (a.rounds || []).some((r) => r.roundKey === 'interview' && !r.skipped)
    ).length;

    return res.json({
      attempts,
      stats: {
        totalAttempts,
        interviewsTaken,
        bestScore,
        latestScore: latestAttempt ? latestAttempt.overallScore : null,
        latestAttempt,
      },
    });
  } catch (err) {
    console.error('get attempts error:', err);
    return res.status(500).json({ error: 'Failed to load attempts.' });
  }
});

router.get('/:id', requireAuth, async (req, res) => {
  try {
    const attempt = await Attempt.findOne({ _id: req.params.id, userId: req.user._id }).lean();
    if (!attempt) {
      return res.status(404).json({ error: 'Attempt not found.' });
    }
    return res.json({ attempt });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load attempt details.' });
  }
});

router.post('/complete', requireAuth, async (req, res) => {
  try {
    const { mode = 'Full Drive', label = '', rounds = [], interviewTranscript = [] } = req.body;

    const normalizedRounds = (Array.isArray(rounds) ? rounds : []).map((r) => ({
      roundName: r.roundName || 'Assessment Round',
      roundKey: r.roundKey || 'aptitude',
      difficulty: r.difficulty || 'Medium',
      totalQuestions: Number(r.totalQuestions) || 0,
      attempted: Number(r.attempted) || 0,
      skipped: Boolean(r.skipped),
      score: r.skipped ? null : Math.min(Math.max(Math.round(Number(r.score) || 0), 0), 100),
      details: r.details || {},
    }));

    const attemptedRounds = normalizedRounds.filter((r) => !r.skipped && r.score !== null);

    // If it was a live interview only and interview score wasn't pre-computed, let AI score it too
    const hasInterview = attemptedRounds.some((r) => r.roundKey === 'interview');
    const transcriptSummary = (Array.isArray(interviewTranscript) ? interviewTranscript : [])
      .map((t) => `${t.role === 'kora' ? 'Kora' : 'Candidate'}: ${t.text}${t.codeSnapshot ? ` [Code (${t.language}): ${t.codeSnapshot.slice(0, 400)}]` : ''}`)
      .join('\n');

    const reviewPrompt = `Evaluate this candidate's placement session honestly and generate a structured AI Performance Review.

CANDIDATE: ${req.user.fullName} (${req.user.course} - ${req.user.branch})
MODE: ${mode}
ROUNDS DATA:
${JSON.stringify(normalizedRounds, null, 2)}

INTERVIEW TRANSCRIPT (if conducted):
${transcriptSummary || '(No live voice interview in this session)'}

INSTRUCTIONS:
1. If a round with roundKey "interview" exists and is not skipped, provide an honest "interviewScore" (0-100) based on technical depth, clarity, code/SQL quality, and ability to handle cross-questions in the transcript. (If there are very few candidate answers, score realistically low, never inflate.)
2. Provide 3-4 concrete, specific "strengths" tied directly to their round performance, code, or interview answers.
3. Provide 3-4 actionable "areasToImprove" tied to observed mistakes, skipped concepts, or interview gaps.
4. Provide "communicationRating" (0.0 to 5.0, one decimal place) and "technicalDepthRating" (0.0 to 5.0, one decimal place).

Return strictly valid JSON:
{
  "interviewScore": 75,
  "strengths": ["...", "...", "..."],
  "areasToImprove": ["...", "...", "..."],
  "communicationRating": 4.1,
  "technicalDepthRating": 3.8,
  "codeReviewNotes": "Short 1-2 sentence synthesis of their coding/SQL performance."
}`;

    let aiReviewData = {
      interviewScore: null,
      strengths: ['Completed assessment rounds systematically'],
      areasToImprove: ['Continue practicing timed problem solving and verbal explanations'],
      communicationRating: 3.5,
      technicalDepthRating: 3.5,
      codeReviewNotes: '',
    };

    try {
      const { data } = await generateAIJSON(reviewPrompt, {
        systemPrompt: 'You are an objective hiring committee reviewer. Output strictly valid JSON.',
        temperature: 0.4,
        timeoutMs: 25000,
      });
      aiReviewData = { ...aiReviewData, ...data };
    } catch (aiErr) {
      console.error('AI review generation fallback:', aiErr.message);
    }

    // Apply AI-computed interview score if interview round was attempted
    if (hasInterview && typeof aiReviewData.interviewScore === 'number') {
      for (const r of normalizedRounds) {
        if (r.roundKey === 'interview' && !r.skipped) {
          r.score = Math.min(Math.max(Math.round(aiReviewData.interviewScore), 0), 100);
        }
      }
    }

    // Recompute strictly across attempted (non-skipped) rounds
    const countedRounds = normalizedRounds.filter((r) => !r.skipped && r.score !== null);
    const overallScore =
      countedRounds.length > 0
        ? Math.round(countedRounds.reduce((sum, r) => sum + r.score, 0) / countedRounds.length)
        : 0;

    const attempt = await Attempt.create({
      userId: req.user._id,
      mode,
      label: label || mode,
      rounds: normalizedRounds,
      overallScore,
      interviewTranscript: Array.isArray(interviewTranscript) ? interviewTranscript : [],
      aiReview: {
        strengths: Array.isArray(aiReviewData.strengths) ? aiReviewData.strengths : [],
        areasToImprove: Array.isArray(aiReviewData.areasToImprove) ? aiReviewData.areasToImprove : [],
        communicationRating: Number(aiReviewData.communicationRating) || 0,
        technicalDepthRating: Number(aiReviewData.technicalDepthRating) || 0,
        codeReviewNotes: aiReviewData.codeReviewNotes || '',
      },
      emailSent: false,
    });

    // Send scorecard email via Brevo
    let emailSent = false;
    try {
      await sendScorecardEmail({ user: req.user, attempt });
      emailSent = true;
      attempt.emailSent = true;
      await attempt.save();
    } catch (emailErr) {
      console.error('Brevo scorecard email error:', emailErr.message);
    }

    return res.status(201).json({
      attempt,
      emailSent,
    });
  } catch (err) {
    console.error('complete attempt error:', err);
    return res.status(500).json({ error: err.message || 'Failed to save attempt.' });
  }
});

export default router;
