import { apiFetch } from './api';

export function getActiveDrive() {
  try {
    const raw = sessionStorage.getItem('kora_active_drive');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveActiveDrive(drive) {
  sessionStorage.setItem('kora_active_drive', JSON.stringify(drive));
}

export function clearActiveDrive() {
  sessionStorage.removeItem('kora_active_drive');
}

export async function advanceDriveOrFinish(drive, roundResult, navigate) {
  const updatedCompleted = [...(drive.completedRounds || []), roundResult];
  const nextIndex = (drive.roundsConfig || []).findIndex(
    (r, idx) => idx > drive.currentRoundIndex && !r.skipped
  );

  if (nextIndex !== -1) {
    const updatedDrive = {
      ...drive,
      completedRounds: updatedCompleted,
      currentRoundIndex: nextIndex,
    };
    saveActiveDrive(updatedDrive);

    const nextRound = drive.roundsConfig[nextIndex];
    if (nextRound.roundKey === 'aptitude' || nextRound.roundKey === 'cs_core') {
      navigate('/assessment', { replace: true });
    } else if (nextRound.roundKey === 'dsa') {
      navigate('/dsa', { replace: true });
    } else {
      navigate('/interview?mode=drive', { replace: true });
    }
    return { finished: false };
  }

  // Also include explicitly skipped rounds in the saved record (marked skipped: true, excluded from score)
  const skippedRounds = (drive.roundsConfig || [])
    .filter((r) => r.skipped)
    .map((r) => ({
      roundName: r.roundName,
      roundKey: r.roundKey,
      difficulty: r.difficulty,
      totalQuestions: 0,
      attempted: 0,
      skipped: true,
      score: null,
    }));

  const finalRounds = [...updatedCompleted, ...skippedRounds];
  const res = await apiFetch('/attempts/complete', {
    method: 'POST',
    body: JSON.stringify({
      mode: drive.mode || 'Full Drive',
      label: drive.label || drive.mode || 'Full Drive',
      rounds: finalRounds,
      interviewTranscript: roundResult?.details?.transcript || [],
    }),
  });

  clearActiveDrive();
  navigate(`/profile?attempt=${res.attempt._id}`, { replace: true });
  return { finished: true, attempt: res.attempt };
}
