export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapLayout(title: string, bodyHtml: string): string {
  return `
    <div style="background:#f8fafc;padding:32px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
      <div style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
        <div style="background:linear-gradient(135deg,#0f172a,#1e3a8a);padding:20px 28px;color:#ffffff;">
          <div style="font-size:11px;letter-spacing:1.4px;text-transform:uppercase;color:#93c5fd;font-weight:700;">MERP Academy</div>
          <h1 style="margin:4px 0 0;font-size:20px;font-weight:700;">${escapeHtml(title)}</h1>
        </div>
        <div style="padding:26px 28px;line-height:1.6;font-size:14px;color:#334155;">
          ${bodyHtml}
        </div>
        <div style="padding:14px 28px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
          Sent by MERP Academy Learning Platform &bull; Prioritize your growth every day.
        </div>
      </div>
    </div>
  `;
}

export function renderOtpTemplate(otp: string, expiresMinutes = 10) {
  const safeOtp = escapeHtml(otp);
  return {
    subject: 'Your MERP Academy Verification Code',
    text: `Your verification code is ${otp}. It expires in ${expiresMinutes} minutes.`,
    html: wrapLayout(
      'Verify Your Email Address',
      `
        <p>Use the 6-digit verification code below to confirm your account. It expires in <strong>${expiresMinutes} minutes</strong>.</p>
        <div style="margin:22px 0;padding:16px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;text-align:center;font-size:30px;font-weight:700;letter-spacing:8px;color:#1e3a8a;">
          ${safeOtp}
        </div>
        <p style="font-size:12px;color:#64748b;">If you did not request this code, you can safely ignore this email.</p>
      `,
    ),
  };
}

export function renderCertificateTemplate(
  learnerName: string,
  courseTitle: string,
  verificationHash: string,
) {
  const safeName = escapeHtml(learnerName);
  const safeCourse = escapeHtml(courseTitle);
  const safeHash = escapeHtml(verificationHash);
  return {
    subject: `Certificate Earned: ${courseTitle}`,
    text: `Congratulations ${learnerName}! You completed ${courseTitle}. Verification Hash: ${verificationHash}`,
    html: wrapLayout(
      'Certificate of Completion',
      `
        <p>Congratulations <strong>${safeName}</strong>!</p>
        <p>You have successfully completed <strong>${safeCourse}</strong> and earned your verified certificate of completion.</p>
        <div style="margin:18px 0;padding:14px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;">
          <div style="font-size:12px;color:#166534;font-weight:600;">SHA-256 Verification Hash</div>
          <code style="font-size:12px;word-break:break-all;color:#14532d;">${safeHash}</code>
        </div>
      `,
    ),
  };
}

export function renderEngagementNudgeTemplate(input: {
  learnerName: string;
  courseTitle: string;
  progressPct: number;
  nextLessonTitle: string;
  daysInactive: number;
  pendingTasks?: string[];
  tier?: 1 | 2 | 3;
}) {
  const safeName = escapeHtml(input.learnerName);
  const safeCourse = escapeHtml(input.courseTitle);
  const safeLesson = escapeHtml(input.nextLessonTitle);
  const pct = Math.max(0, Math.min(100, Math.round(input.progressPct)));
  const tier = input.tier ?? 1;

  const heading =
    tier === 3
      ? 'Priority Check-In: Resume Your Course Today'
      : tier === 2
        ? 'Don’t Lose Your Progress — Continue Learning'
        : 'Your Learning Seat Is Waiting';

  const tasksHtml =
    input.pendingTasks && input.pendingTasks.length > 0
      ? `
        <div style="margin:14px 0;padding:12px 14px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;">
          <div style="font-size:12px;color:#92400e;font-weight:700;">PENDING TASKS &amp; ASSESSMENTS</div>
          <ul style="margin:6px 0 0;padding-left:18px;color:#78350f;font-size:13px;">
            ${input.pendingTasks.slice(0, 4).map((t) => `<li>${escapeHtml(t)}</li>`).join('')}
          </ul>
        </div>
      `
      : '';

  return {
    subject:
      tier === 3
        ? `[Priority] We miss you in ${input.courseTitle} (${pct}% complete)`
        : `Keep your momentum in ${input.courseTitle} (${pct}% complete)`,
    text: `Hi ${input.learnerName}, you're ${pct}% through ${input.courseTitle}. Your next lesson "${input.nextLessonTitle}" is waiting for you!`,
    html: wrapLayout(
      heading,
      `
        <p>Hi <strong>${safeName}</strong>,</p>
        <p>We noticed it has been <strong>${input.daysInactive} days</strong> since your last session in <strong>${safeCourse}</strong>. Your progress matters to us, and you're already <strong>${pct}%</strong> of the way there!</p>
        <div style="margin:18px 0;background:#e2e8f0;border-radius:999px;height:10px;overflow:hidden;">
          <div style="width:${pct}%;background:#2563eb;height:100%;"></div>
        </div>
        <div style="margin:16px 0;padding:14px;background:#eff6ff;border-left:4px solid #2563eb;border-radius:0 8px 8px 0;">
          <div style="font-size:12px;color:#1e40af;font-weight:700;">UP NEXT FOR YOU</div>
          <div style="font-size:15px;font-weight:600;color:#0f172a;margin-top:2px;">${safeLesson}</div>
        </div>
        ${tasksHtml}
        <p>Even 10 minutes today keeps your streak alive and brings you closer to your verified certificate.</p>
      `,
    ),
  };
}

export function renderMilestoneTemplate(input: {
  learnerName: string;
  courseTitle: string;
  milestonePct: number;
}) {
  const safeName = escapeHtml(input.learnerName);
  const safeCourse = escapeHtml(input.courseTitle);
  return {
    subject: `Milestone Unlocked: ${input.milestonePct}% of ${input.courseTitle}!`,
    text: `Way to go ${input.learnerName}! You've reached ${input.milestonePct}% in ${input.courseTitle}. Keep going!`,
    html: wrapLayout(
      `${input.milestonePct}% Milestone Reached!`,
      `
        <p>Awesome work, <strong>${safeName}</strong>!</p>
        <p>You just crossed <strong>${input.milestonePct}% completion</strong> in <strong>${safeCourse}</strong>. Most learners who reach this milestone finish the entire course and earn their verified certificate.</p>
        <p>Keep up the outstanding pace—your next lesson is ready whenever you are.</p>
      `,
    ),
  };
}
