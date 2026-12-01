// const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';

// async function sendBrevoEmail({ toEmail, toName, subject, htmlContent }) {
//   const apiKey = process.env.BREVO_API_KEY;
//   const senderEmail = process.env.BREVO_SENDER_EMAIL;

//   if (!apiKey || !senderEmail) {
//     throw new Error('Brevo credentials are not configured on the server');
//   }

//   const res = await fetch(BREVO_URL, {
//     method: 'POST',
//     headers: {
//       accept: 'application/json',
//       'api-key': apiKey,
//       'content-type': 'application/json',
//     },
//     body: JSON.stringify({
//       sender: { name: 'Kora Placement Studio', email: senderEmail },
//       to: [{ email: toEmail, name: toName || toEmail }],
//       subject,
//       htmlContent,
//     }),
//   });

//   if (!res.ok) {
//     const errText = await res.text().catch(() => '');
//     throw new Error(`Brevo API error (${res.status}): ${errText}`);
//   }

//   return res.json();
// }

// export async function sendOtpEmail(email, fullName, otpCode) {
//   const htmlContent = `
//   <div style="background:#F7F7F5;padding:40px 20px;font-family:'Inter',Arial,sans-serif;color:#111317;">
//     <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid #E8E7E3;border-radius:18px;padding:36px;">
//       <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#C85A32;font-weight:700;margin-bottom:10px;">
//         CAMPUS RECRUITMENT, REHEARSED
//       </div>
//       <h1 style="font-family:Georgia,serif;font-size:28px;font-weight:600;margin:0 0 14px;color:#111317;">
//         Verify your Kora account
//       </h1>
//       <p style="font-size:15px;line-height:1.6;color:#52525B;margin:0 0 24px;">
//         Hi ${fullName || 'Candidate'}, use this one-time verification code to finish setting up your Kora workspace. It expires in 10 minutes.
//       </p>
//       <div style="background:#111317;color:#F7F7F5;border-radius:12px;padding:22px;text-align:center;font-family:'Courier New',monospace;font-size:32px;font-weight:700;letter-spacing:0.28em;margin-bottom:24px;">
//         ${otpCode}
//       </div>
//       <p style="font-size:12px;color:#71717A;margin:0;">
//         If you didn't request this code, you can safely ignore this email.
//       </p>
//     </div>
//   </div>`;

//   return sendBrevoEmail({
//     toEmail: email,
//     toName: fullName,
//     subject: `${otpCode} is your Kora verification code`,
//     htmlContent,
//   });
// }

// export async function sendScorecardEmail({ user, attempt }) {
//   const attemptedRounds = (attempt.rounds || []).filter((r) => !r.skipped);
//   const roundRows = attemptedRounds
//     .map(
//       (r) => `
//       <tr>
//         <td style="padding:10px 0;border-bottom:1px solid #ECEBE6;font-size:14px;color:#111317;font-weight:500;">
//           ${r.roundName} <span style="color:#71717A;font-weight:400;">(${r.difficulty})</span>
//         </td>
//         <td style="padding:10px 0;border-bottom:1px solid #ECEBE6;font-size:14px;font-weight:700;text-align:right;color:#C85A32;">
//           ${r.score ?? 0}%
//         </td>
//       </tr>`
//     )
//     .join('');

//   const strengthsHtml = (attempt.aiReview?.strengths || [])
//     .map((s) => `<li style="margin-bottom:6px;color:#27272A;">${s}</li>`)
//     .join('');

//   const improveHtml = (attempt.aiReview?.areasToImprove || [])
//     .map((s) => `<li style="margin-bottom:6px;color:#27272A;">${s}</li>`)
//     .join('');

//   const htmlContent = `
//   <div style="background:#F7F7F5;padding:40px 20px;font-family:'Inter',Arial,sans-serif;color:#111317;">
//     <div style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #E8E7E3;border-radius:20px;padding:36px;">
//       <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#C85A32;font-weight:700;margin-bottom:8px;">
//         KORA SCORECARD & AI REVIEW
//       </div>
//       <h1 style="font-family:Georgia,serif;font-size:28px;margin:0 0 6px;color:#111317;">
//         ${attempt.mode} Summary for ${user.fullName}
//       </h1>
//       <p style="font-size:13px;color:#71717A;margin:0 0 24px;">
//         ${user.course} · ${user.branch} · Class of ${user.graduationYear}
//       </p>

//       <div style="background:#111317;color:#FFFFFF;border-radius:14px;padding:24px;margin-bottom:24px;display:flex;justify-content:space-between;align-items:center;">
//         <div>
//           <div style="font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#A1A1AA;margin-bottom:6px;">
//             OVERALL · ${attemptedRounds.length} ROUND${attemptedRounds.length === 1 ? '' : 'S'} COUNTED
//           </div>
//           <div style="font-family:Georgia,serif;font-size:44px;font-weight:700;line-height:1;">
//             ${attempt.overallScore}
//           </div>
//         </div>
//       </div>

//       <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
//         ${roundRows}
//       </table>

//       <div style="margin-bottom:20px;">
//         <div style="font-size:13px;font-weight:700;margin-bottom:8px;color:#111317;">Ratings</div>
//         <div style="font-size:14px;color:#3F3F46;">
//           Communication: <strong>${attempt.aiReview?.communicationRating ?? 0}/5</strong> &nbsp;|&nbsp;
//           Technical Depth: <strong>${attempt.aiReview?.technicalDepthRating ?? 0}/5</strong>
//         </div>
//       </div>

//       ${
//         strengthsHtml
//           ? `<div style="margin-bottom:18px;">
//                <div style="font-size:13px;font-weight:700;margin-bottom:8px;color:#111317;">Strengths</div>
//                <ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.5;">${strengthsHtml}</ul>
//              </div>`
//           : ''
//       }

//       ${
//         improveHtml
//           ? `<div style="margin-bottom:18px;">
//                <div style="font-size:13px;font-weight:700;margin-bottom:8px;color:#111317;">Areas to Improve</div>
//                <ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.5;">${improveHtml}</ul>
//              </div>`
//           : ''
//       }

//       <p style="font-size:12px;color:#71717A;margin-top:24px;border-top:1px solid #ECEBE6;padding-top:16px;">
//         Skipped rounds are excluded from your final score. Keep rehearsing on Kora.
//       </p>
//     </div>
//   </div>`;

//   return sendBrevoEmail({
//     toEmail: user.email,
//     toName: user.fullName,
//     subject: `Your Kora Scorecard: ${attempt.overallScore}/100 (${attempt.mode})`,
//     htmlContent,
//   });
// }


/////////////////////////////////////////////////////

// const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';

// // Set BREVO_EMAIL_ENABLED=true in .env once Brevo SMTP is activated
// const isBrevoEnabled = () =>
//   String(process.env.BREVO_EMAIL_ENABLED || '').toLowerCase() === 'true';

// async function sendBrevoEmail({ toEmail, toName, subject, htmlContent, fallbackMeta = {} }) {
//   if (!isBrevoEnabled()) {
//     console.warn('[Brevo paused] Email sending is temporarily disabled until SMTP activation.', {
//       toEmail,
//       subject,
//       ...fallbackMeta,
//     });
//     return { skipped: true, reason: 'BREVO_EMAIL_ENABLED_FALSE', ...fallbackMeta };
//   }

//   const apiKey = process.env.BREVO_API_KEY;
//   const senderEmail = process.env.BREVO_SENDER_EMAIL;

//   if (!apiKey || !senderEmail) {
//     console.warn('[Brevo skipped] Missing BREVO_API_KEY or BREVO_SENDER_EMAIL.', {
//       toEmail,
//       subject,
//       ...fallbackMeta,
//     });
//     return { skipped: true, reason: 'MISSING_BREVO_CONFIG', ...fallbackMeta };
//   }

//   try {
//     const res = await fetch(BREVO_URL, {
//       method: 'POST',
//       headers: {
//         accept: 'application/json',
//         'api-key': apiKey,
//         'content-type': 'application/json',
//       },
//       body: JSON.stringify({
//         sender: { name: 'Kora Placement Studio', email: senderEmail },
//         to: [{ email: toEmail, name: toName || toEmail }],
//         subject,
//         htmlContent,
//       }),
//     });

//     if (!res.ok) {
//       const errText = await res.text().catch(() => '');
//       console.warn(`[Brevo bypassed] API error (${res.status}): ${errText}`, {
//         toEmail,
//         ...fallbackMeta,
//       });
//       return { skipped: true, status: res.status, error: errText, ...fallbackMeta };
//     }

//     return res.json();
//   } catch (err) {
//     console.warn('[Brevo bypassed] Network/request error:', err?.message || err, {
//       toEmail,
//       ...fallbackMeta,
//     });
//     return { skipped: true, error: err?.message || 'Request failed', ...fallbackMeta };
//   }
// }

// export async function sendOtpEmail(email, fullName, otpCode) {
//   console.log(`[DEV OTP] Email: ${email} | OTP: ${otpCode}`);

//   const htmlContent = `
//   <div style="background:#F7F7F5;padding:40px 20px;font-family:'Inter',Arial,sans-serif;color:#111317;">
//     <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid #E8E7E3;border-radius:18px;padding:36px;">
//       <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#C85A32;font-weight:700;margin-bottom:10px;">
//         CAMPUS RECRUITMENT, REHEARSED
//       </div>
//       <h1 style="font-family:Georgia,serif;font-size:28px;font-weight:600;margin:0 0 14px;color:#111317;">
//         Verify your Kora account
//       </h1>
//       <p style="font-size:15px;line-height:1.6;color:#52525B;margin:0 0 24px;">
//         Hi ${fullName || 'Candidate'}, use this one-time verification code to finish setting up your Kora workspace. It expires in 10 minutes.
//       </p>
//       <div style="background:#111317;color:#F7F7F5;border-radius:12px;padding:22px;text-align:center;font-family:'Courier New',monospace;font-size:32px;font-weight:700;letter-spacing:0.28em;margin-bottom:24px;">
//         ${otpCode}
//       </div>
//       <p style="font-size:12px;color:#71717A;margin:0;">
//         If you didn't request this code, you can safely ignore this email.
//       </p>
//     </div>
//   </div>`;

//   return sendBrevoEmail({
//     toEmail: email,
//     toName: fullName,
//     subject: `${otpCode} is your Kora verification code`,
//     htmlContent,
//     fallbackMeta: { devOtp: otpCode },
//   });
// }

// export async function sendScorecardEmail({ user, attempt }) {
//   const attemptedRounds = (attempt.rounds || []).filter((r) => !r.skipped);
//   const roundRows = attemptedRounds
//     .map(
//       (r) => `
//       <tr>
//         <td style="padding:10px 0;border-bottom:1px solid #ECEBE6;font-size:14px;color:#111317;font-weight:500;">
//           ${r.roundName} <span style="color:#71717A;font-weight:400;">(${r.difficulty})</span>
//         </td>
//         <td style="padding:10px 0;border-bottom:1px solid #ECEBE6;font-size:14px;font-weight:700;text-align:right;color:#C85A32;">
//           ${r.score ?? 0}%
//         </td>
//       </tr>`
//     )
//     .join('');

//   const strengthsHtml = (attempt.aiReview?.strengths || [])
//     .map((s) => `<li style="margin-bottom:6px;color:#27272A;">${s}</li>`)
//     .join('');

//   const improveHtml = (attempt.aiReview?.areasToImprove || [])
//     .map((s) => `<li style="margin-bottom:6px;color:#27272A;">${s}</li>`)
//     .join('');

//   const htmlContent = `
//   <div style="background:#F7F7F5;padding:40px 20px;font-family:'Inter',Arial,sans-serif;color:#111317;">
//     <div style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #E8E7E3;border-radius:20px;padding:36px;">
//       <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#C85A32;font-weight:700;margin-bottom:8px;">
//         KORA SCORECARD & AI REVIEW
//       </div>
//       <h1 style="font-family:Georgia,serif;font-size:28px;margin:0 0 6px;color:#111317;">
//         ${attempt.mode} Summary for ${user.fullName}
//       </h1>
//       <p style="font-size:13px;color:#71717A;margin:0 0 24px;">
//         ${user.course} · ${user.branch} · Class of ${user.graduationYear}
//       </p>

//       <div style="background:#111317;color:#FFFFFF;border-radius:14px;padding:24px;margin-bottom:24px;display:flex;justify-content:space-between;align-items:center;">
//         <div>
//           <div style="font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#A1A1AA;margin-bottom:6px;">
//             OVERALL · ${attemptedRounds.length} ROUND${attemptedRounds.length === 1 ? '' : 'S'} COUNTED
//           </div>
//           <div style="font-family:Georgia,serif;font-size:44px;font-weight:700;line-height:1;">
//             ${attempt.overallScore}
//           </div>
//         </div>
//       </div>

//       <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
//         ${roundRows}
//       </table>

//       <div style="margin-bottom:20px;">
//         <div style="font-size:13px;font-weight:700;margin-bottom:8px;color:#111317;">Ratings</div>
//         <div style="font-size:14px;color:#3F3F46;">
//           Communication: <strong>${attempt.aiReview?.communicationRating ?? 0}/5</strong> &nbsp;|&nbsp;
//           Technical Depth: <strong>${attempt.aiReview?.technicalDepthRating ?? 0}/5</strong>
//         </div>
//       </div>

//       ${strengthsHtml
//       ? `<div style="margin-bottom:18px;">
//                <div style="font-size:13px;font-weight:700;margin-bottom:8px;color:#111317;">Strengths</div>
//                <ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.5;">${strengthsHtml}</ul>
//              </div>`
//       : ''
//     }

//       ${improveHtml
//       ? `<div style="margin-bottom:18px;">
//                <div style="font-size:13px;font-weight:700;margin-bottom:8px;color:#111317;">Areas to Improve</div>
//                <ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.5;">${improveHtml}</ul>
//              </div>`
//       : ''
//     }

//       <p style="font-size:12px;color:#71717A;margin-top:24px;border-top:1px solid #ECEBE6;padding-top:16px;">
//         Skipped rounds are excluded from your final score. Keep rehearsing on Kora.
//       </p>
//     </div>
//   </div>`;

//   return sendBrevoEmail({
//     toEmail: user.email,
//     toName: user.fullName,
//     subject: `Your Kora Scorecard: ${attempt.overallScore}/100 (${attempt.mode})`,
//     htmlContent,
//   });
// }



////////////////////////////////


const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';

async function sendBrevoEmail({ toEmail, toName, subject, htmlContent }) {
  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.BREVO_SENDER_EMAIL;

  if (!apiKey || !senderEmail) {
    throw new Error('Brevo credentials are not configured on the server');
  }

  const res = await fetch(BREVO_URL, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'api-key': apiKey,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      sender: { name: 'Kora Placement Studio', email: senderEmail },
      to: [{ email: toEmail, name: toName || toEmail }],
      subject,
      htmlContent,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Brevo API error (${res.status}): ${errText}`);
  }

  return res.json();
}

export async function sendOtpEmail(email, fullName, otpCode) {
  const htmlContent = `
  <div style="background:#F7F7F5;padding:40px 20px;font-family:'Inter',Arial,sans-serif;color:#111317;">
    <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid #E8E7E3;border-radius:18px;padding:36px;">
      <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#C85A32;font-weight:700;margin-bottom:10px;">
        CAMPUS RECRUITMENT, REHEARSED
      </div>
      <h1 style="font-family:Georgia,serif;font-size:28px;font-weight:600;margin:0 0 14px;color:#111317;">
        Verify your Kora account
      </h1>
      <p style="font-size:15px;line-height:1.6;color:#52525B;margin:0 0 24px;">
        Hi ${fullName || 'Candidate'}, use this one-time verification code to finish setting up your Kora workspace. It expires in 10 minutes.
      </p>
      <div style="background:#111317;color:#F7F7F5;border-radius:12px;padding:22px;text-align:center;font-family:'Courier New',monospace;font-size:32px;font-weight:700;letter-spacing:0.28em;margin-bottom:24px;">
        ${otpCode}
      </div>
      <p style="font-size:12px;color:#71717A;margin:0;">
        If you didn't request this code, you can safely ignore this email.
      </p>
    </div>
  </div>`;

  return sendBrevoEmail({
    toEmail: email,
    toName: fullName,
    subject: `${otpCode} is your Kora verification code`,
    htmlContent,
  });
}

export async function sendScorecardEmail({ user, attempt }) {
  const attemptedRounds = (attempt.rounds || []).filter((r) => !r.skipped);
  const roundRows = attemptedRounds
    .map(
      (r) => `
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #ECEBE6;font-size:14px;color:#111317;font-weight:500;">
          ${r.roundName} <span style="color:#71717A;font-weight:400;">(${r.difficulty})</span>
        </td>
        <td style="padding:10px 0;border-bottom:1px solid #ECEBE6;font-size:14px;font-weight:700;text-align:right;color:#C85A32;">
          ${r.score ?? 0}%
        </td>
      </tr>`
    )
    .join('');

  const strengthsHtml = (attempt.aiReview?.strengths || [])
    .map((s) => `<li style="margin-bottom:6px;color:#27272A;">${s}</li>`)
    .join('');

  const improveHtml = (attempt.aiReview?.areasToImprove || [])
    .map((s) => `<li style="margin-bottom:6px;color:#27272A;">${s}</li>`)
    .join('');

  const htmlContent = `
  <div style="background:#F7F7F5;padding:40px 20px;font-family:'Inter',Arial,sans-serif;color:#111317;">
    <div style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #E8E7E3;border-radius:20px;padding:36px;">
      <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#C85A32;font-weight:700;margin-bottom:8px;">
        KORA SCORECARD & AI REVIEW
      </div>
      <h1 style="font-family:Georgia,serif;font-size:28px;margin:0 0 6px;color:#111317;">
        ${attempt.mode} Summary for ${user.fullName}
      </h1>
      <p style="font-size:13px;color:#71717A;margin:0 0 24px;">
        ${user.course} · ${user.branch} · Class of ${user.graduationYear}
      </p>

      <div style="background:#111317;color:#FFFFFF;border-radius:14px;padding:24px;margin-bottom:24px;display:flex;justify-content:space-between;align-items:center;">
        <div>
          <div style="font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#A1A1AA;margin-bottom:6px;">
            OVERALL · ${attemptedRounds.length} ROUND${attemptedRounds.length === 1 ? '' : 'S'} COUNTED
          </div>
          <div style="font-family:Georgia,serif;font-size:44px;font-weight:700;line-height:1;">
            ${attempt.overallScore}
          </div>
        </div>
      </div>

      <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
        ${roundRows}
      </table>

      <div style="margin-bottom:20px;">
        <div style="font-size:13px;font-weight:700;margin-bottom:8px;color:#111317;">Ratings</div>
        <div style="font-size:14px;color:#3F3F46;">
          Communication: <strong>${attempt.aiReview?.communicationRating ?? 0}/5</strong> &nbsp;|&nbsp;
          Technical Depth: <strong>${attempt.aiReview?.technicalDepthRating ?? 0}/5</strong>
        </div>
      </div>

      ${strengthsHtml
      ? `<div style="margin-bottom:18px;">
               <div style="font-size:13px;font-weight:700;margin-bottom:8px;color:#111317;">Strengths</div>
               <ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.5;">${strengthsHtml}</ul>
             </div>`
      : ''
    }

      ${improveHtml
      ? `<div style="margin-bottom:18px;">
               <div style="font-size:13px;font-weight:700;margin-bottom:8px;color:#111317;">Areas to Improve</div>
               <ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.5;">${improveHtml}</ul>
             </div>`
      : ''
    }

      <p style="font-size:12px;color:#71717A;margin-top:24px;border-top:1px solid #ECEBE6;padding-top:16px;">
        Skipped rounds are excluded from your final score. Keep rehearsing on Kora.
      </p>
    </div>
  </div>`;

  return sendBrevoEmail({
    toEmail: user.email,
    toName: user.fullName,
    subject: `Your Kora Scorecard: ${attempt.overallScore}/100 (${attempt.mode})`,
    htmlContent,
  });
}