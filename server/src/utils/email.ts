import nodemailer from "nodemailer";
import { env } from "../config/env.js";

/**
 * Branded transactional email helper for "SeatVision by 3click".
 * Uses SMTP when configured via env, otherwise logs a safe preview (never logs secrets).
 */
export async function sendBrandedEmail(input: {
  to: string;
  subject: string;
  heading: string;
  bodyLines: string[];
  ctaLabel?: string;
  ctaUrl?: string;
}): Promise<{ delivered: boolean; mode: "SMTP" | "PREVIEW_LOG" }> {
  const html = `
  <div style="background:#080808;color:#dfe7e0;font-family:Onest,Arial,sans-serif;padding:28px;border-radius:12px;max-width:580px;margin:0 auto;">
    <div style="border-bottom:1px solid #2a2a30;padding-bottom:14px;margin-bottom:18px;">
      <strong style="color:#e0231c;letter-spacing:0.12em;font-size:12px;text-transform:uppercase;">SeatVision by 3click</strong>
      <h1 style="margin:8px 0 0;font-size:22px;font-weight:400;color:#dfe7e0;">${input.heading}</h1>
    </div>
    ${input.bodyLines.map((line) => `<p style="line-height:1.6;color:#c9d1ca;font-size:14px;">${line}</p>`).join("")}
    ${
      input.ctaLabel && input.ctaUrl
        ? `<p style="margin-top:20px;"><a href="${input.ctaUrl}" style="background:#e0231c;color:#fff;text-decoration:none;padding:10px 18px;border-radius:6px;display:inline-block;">${input.ctaLabel}</a></p>`
        : ""
    }
    <p style="margin-top:24px;padding-top:12px;border-top:1px solid #2a2a30;font-size:11px;color:#8a928b;">
      Sent by SeatVision by 3click · Multi-Theatre 3D Seat Booking Platform
    </p>
  </div>`;

  const smtpHost = process.env.SMTP_HOST;
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;

  if (smtpHost && smtpUser && smtpPass) {
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: { user: smtpUser, pass: smtpPass },
    });
    await transporter.sendMail({
      from: `"SeatVision by 3click" <${smtpUser}>`,
      to: input.to,
      subject: input.subject,
      html,
    });
    return { delivered: true, mode: "SMTP" };
  }

  if (env.NODE_ENV !== "test") {
    console.log(`[SeatVision by 3click Email Preview] To: ${input.to} | Subject: ${input.subject}`);
  }
  return { delivered: true, mode: "PREVIEW_LOG" };
}
