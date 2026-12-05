// Runs automatically after every verified Netlify Forms submission
// (Netlify triggers any function named "submission-created").
// For the "interested" form, it emails the signer the waiver PDF through Resend.
//
// Netlify environment variables (Site configuration → Environment variables):
//   RESEND_API_KEY  required. From resend.com → API Keys.
//   MAIL_FROM       optional. Defaults to Resend's test sender, which can only
//                   deliver to the email address on your Resend account.
//                   After verifying the domain: "Automotive Survival <knowyourcar@automotivesurvival.com>"
//   MAIL_REPLY_TO   optional. Where student replies go (e.g. Cleveland's inbox).

const WAIVER_PATH = "/downloads/automotive-survival-waiver.pdf";

const escapeHtml = (value = "") =>
  String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const COURSE_LABELS = {
  "half-day": "Half-Day Class (~3 hours, $89)",
  "full-day": "Full-Day Class (6–8 hours, $199.99)",
  "parent-teen": "Parent &amp; Teen Package",
  "private-group": "Private Group Experience",
  "not-sure": "Not sure yet: more information",
};

function buildEmail({ name, course, gift_card }) {
  const first = escapeHtml(String(name || "").trim().split(/\s+/)[0] || "there");
  const courseLine = COURSE_LABELS[course] ? `<p><strong>You told us you're interested in:</strong> ${COURSE_LABELS[course]}</p>` : "";
  const giftLine = gift_card === "yes" ? "<p>You also asked about a gift card. Cleveland will follow up with the details.</p>" : "";

  return `
  <div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#111;max-width:600px">
    <p>Hi ${first},</p>
    <p>Thanks for your interest in the <strong>Guide to Automotive Survival</strong>! Cleveland will reach out soon with upcoming class dates.</p>
    ${courseLine}
    ${giftLine}
    <h3 style="margin:24px 0 8px">📝 Your safety waiver</h3>
    <p>Our liability waiver is attached. Every student needs a signed copy before class. Please print, read, and sign it ahead of time to speed up check-in. (We'll also have printed copies at the shop.)</p>
    <h3 style="margin:24px 0 8px">🥾 Dress code (strictly enforced)</h3>
    <ul>
      <li><strong>Footwear:</strong> closed-toe shoes with good traction (boots or sturdy sneakers). No sandals, slides, heels, or canvas mesh shoes.</li>
      <li><strong>Apparel:</strong> comfortable clothes you don't mind getting dirty or oily.</li>
      <li><strong>Safety:</strong> no loose clothing, dangling hoodie strings, or dangling jewelry. Long hair tied back behind your shoulders.</li>
    </ul>
    <h3 style="margin:24px 0 8px">🧰 What to bring</h3>
    <p>Your signed waiver, a notebook and pen if you like taking notes, and an eagerness to learn. We supply the safety glasses, gloves, tools, engines, and vehicles.</p>
    <p>Questions? Just reply to this email.</p>
    <p>See you in the shop!<br>Automotive Survival ATX<br>4424 Brandt Rd, Austin, TX 78744</p>
  </div>`;
}

exports.handler = async (event) => {
  let payload;
  try {
    payload = JSON.parse(event.body).payload;
  } catch {
    return { statusCode: 400, body: "Bad payload" };
  }

  if (payload.form_name !== "interested") return { statusCode: 200, body: "Ignored" };

  const data = payload.data || {};
  const to = String(data.email || "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return { statusCode: 200, body: "No valid email" };

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.error("RESEND_API_KEY is not set; waiver email not sent.");
    return { statusCode: 200, body: "Email not configured" };
  }

  const siteUrl = process.env.URL || "https://www.guidetoautomotivesurvival.com";
  const message = {
    from: process.env.MAIL_FROM || "Automotive Survival <onboarding@resend.dev>",
    to: [to],
    subject: "Thanks for your interest! Your Automotive Survival class waiver 🚗",
    html: buildEmail(data),
    attachments: [{ filename: "Automotive-Survival-Waiver.pdf", path: siteUrl + WAIVER_PATH }],
  };
  if (process.env.MAIL_REPLY_TO) message.reply_to = process.env.MAIL_REPLY_TO;

  // Never fail the submission itself because of email trouble; just log it.
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(message),
    });
    if (!res.ok) console.error("Resend error", res.status, await res.text());
  } catch (error) {
    console.error("Waiver email failed:", error);
  }
  return { statusCode: 200, body: "OK" };
};
