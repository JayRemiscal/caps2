// Supabase Edge Function: send-election-email
// Uses Amazon SES via @aws-sdk/client-ses in Deno runtime

// Ambient declaration for editors without Deno language support
declare const Deno: any;

// @ts-ignore: Deno npm import specifier used by Supabase Edge Functions
import { SESClient, SendEmailCommand } from 'npm:@aws-sdk/client-ses@^3.700.0';

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const REGION = Deno.env.get('AWS_REGION') || 'ap-southeast-2';
const ACCESS_KEY_ID = Deno.env.get('AWS_ACCESS_KEY_ID');
const SECRET_ACCESS_KEY = Deno.env.get('AWS_SECRET_ACCESS_KEY');
const SENDER = 'MMA Election System <noreply@mma-ems.online>';

function getSESClient(): SESClient {
  if (!ACCESS_KEY_ID || !SECRET_ACCESS_KEY) {
    throw new Error('AWS credentials (AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY) are not set in environment secrets.');
  }
  return new SESClient({
    region: REGION,
    credentials: {
      accessKeyId: ACCESS_KEY_ID,
      secretAccessKey: SECRET_ACCESS_KEY,
    },
  });
}

// ── Email Templates ──────────────────────────────────────────────

interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

function buildEmail(type: string, data: Record<string, any>): EmailContent {
  const brandHeader = `
    <div style="background: linear-gradient(135deg, #003399 0%, #0044CC 100%); padding: 24px; text-align: center; border-bottom: 4px solid #FFCC33; border-radius: 12px 12px 0 0;">
      <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 700; letter-spacing: -0.5px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
        Mindanao Mission Academy
      </h1>
      <p style="color: #FFCC33; margin: 4px 0 0 0; font-size: 13px; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
        Central Student Assembly • Election System
      </p>
    </div>
  `;

  const brandFooter = `
    <div style="padding: 20px 24px; text-align: center; font-size: 12px; color: #64748b; background-color: #f8fafc; border-top: 1px solid #e2e8f0; border-radius: 0 0 12px 12px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
      <p style="margin: 0 0 4px 0; font-weight: 600; color: #334155;">Mindanao Mission Academy — CeSA Portal</p>
      <p style="margin: 0; color: #94a3b8;">This is an automated notification. Please do not reply directly to this email.</p>
    </div>
  `;

  const wrapTemplate = (contentHtml: string) => `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
    </head>
    <body style="margin: 0; padding: 24px 12px; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
      <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08); overflow: hidden; border: 1px solid #e2e8f0;">
        ${brandHeader}
        <div style="padding: 32px 28px; color: #1e293b; line-height: 1.6; font-size: 15px;">
          ${contentHtml}
        </div>
        ${brandFooter}
      </div>
    </body>
    </html>
  `;

  switch (type) {
    // 1. voting_otp
    case 'voting_otp': {
      const voterName = data.voter_name || data.student_name || 'Voter';
      const passcode = data.passcode || data.otp || '';
      const electionName = data.election_name || 'Student Council Election';
      const expiration = data.expiration_time || data['expiration time'] || '10 minutes';

      return {
        subject: `Your Voting Passcode — ${electionName}`,
        html: wrapTemplate(`
          <h2 style="margin: 0 0 16px 0; color: #003399; font-size: 18px; font-weight: 700;">Hello ${voterName},</h2>
          <p style="margin: 0 0 20px 0; color: #334155;">
            You have initiated the voting process for the <strong>${electionName}</strong>. Use the One-Time Passcode (OTP) below to authenticate your ballot:
          </p>
          <div style="background-color: #f8fafc; border: 2px dashed #003399; border-radius: 12px; padding: 24px; text-align: center; margin: 24px 0;">
            <span style="font-size: 12px; text-transform: uppercase; letter-spacing: 1.5px; color: #64748b; font-weight: 700; display: block; margin-bottom: 8px;">Your One-Time Passcode</span>
            <div style="font-size: 36px; font-weight: 800; letter-spacing: 8px; color: #003399; font-family: monospace;">
              ${passcode}
            </div>
            <p style="margin: 12px 0 0 0; font-size: 13px; color: #b91c1c; font-weight: 600;">
              ⏳ Valid for ${expiration}. Do not share this code with anyone.
            </p>
          </div>
          <p style="margin: 20px 0 0 0; font-size: 13px; color: #64748b;">
            If you did not request this code, please inform the CeSA Election Committee immediately.
          </p>
        `),
        text: `Hello ${voterName},\n\nYour One-Time Passcode for ${electionName} is: ${passcode}\n\nThis code expires in ${expiration}. Do not share this code with anyone.\n\nMindanao Mission Academy CeSA`,
      };
    }

    // 2. admin_notification
    case 'admin_notification': {
      const studentName = data.student_name || 'Candidate';
      const position = data.position || 'Student Council Officer';
      const party = data.party || 'Independent';
      const date = data.date || new Date().toLocaleString();
      const notes = data.message || data.notes || '';

      return {
        subject: `[CeSA Alert] New Candidacy Application: ${studentName}`,
        html: wrapTemplate(`
          <div style="border-left: 4px solid #003399; padding-left: 16px; margin-bottom: 20px;">
            <h2 style="margin: 0; color: #003399; font-size: 18px; font-weight: 700;">New Candidacy Application Submitted</h2>
            <p style="margin: 4px 0 0 0; color: #64748b; font-size: 13px;">Submitted on ${date}</p>
          </div>
          <p style="margin: 0 0 16px 0; color: #334155;">
            A student has submitted an application for candidacy in the upcoming CeSA elections:
          </p>
          <table style="width: 100%; border-collapse: collapse; margin: 16px 0; background: #f8fafc; border-radius: 8px; overflow: hidden; border: 1px solid #e2e8f0;">
            <tr>
              <td style="padding: 10px 14px; font-size: 13px; font-weight: 600; color: #64748b; border-bottom: 1px solid #e2e8f0; width: 35%;">Applicant</td>
              <td style="padding: 10px 14px; font-size: 14px; font-weight: 700; color: #0f172a; border-bottom: 1px solid #e2e8f0;">${studentName}</td>
            </tr>
            <tr>
              <td style="padding: 10px 14px; font-size: 13px; font-weight: 600; color: #64748b; border-bottom: 1px solid #e2e8f0;">Position</td>
              <td style="padding: 10px 14px; font-size: 14px; font-weight: 700; color: #003399; border-bottom: 1px solid #e2e8f0;">${position}</td>
            </tr>
            <tr>
              <td style="padding: 10px 14px; font-size: 13px; font-weight: 600; color: #64748b;">Party Affiliation</td>
              <td style="padding: 10px 14px; font-size: 14px; font-weight: 700; color: ${party === 'Independent' ? '#b45309' : '#003399'};">${party}</td>
            </tr>
          </table>
          ${notes ? `<div style="background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; padding: 12px 16px; margin: 16px 0; font-size: 13px; color: #92400e;"><strong>Notes:</strong> ${notes}</div>` : ''}
          <div style="margin-top: 24px; text-align: center;">
            <a href="https://mma-ems.vercel.app" style="background: #003399; color: #ffffff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 14px; display: inline-block;">
              Open Admin Portal to Review
            </a>
          </div>
        `),
        text: `New Candidacy Application:\nApplicant: ${studentName}\nPosition: ${position}\nParty: ${party}\nDate: ${date}\n\nPlease review at https://mma-ems.vercel.app`,
      };
    }

    // 3. grade_request
    case 'grade_request': {
      const studentName = data.student_name || 'Student';
      const studentId = data.student_id || 'N/A';
      const fields = data.fields_to_update || 'GWA, Behavior Grade, Religion, Baptized status, Transferee status';
      const date = data.date || new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
      const portalLink = data.portal_link || 'https://mma-ems.vercel.app';

      return {
        subject: `Grade & Record Verification Request — ${studentName} (#${studentId})`,
        html: wrapTemplate(`
          <h2 style="margin: 0 0 16px 0; color: #003399; font-size: 18px; font-weight: 700;">Record Verification Request</h2>
          <p style="margin: 0 0 16px 0; color: #334155;">
            A student has requested academic and record verification for their candidacy application:
          </p>
          <div style="background: #f8fafc; border-radius: 8px; border: 1px solid #e2e8f0; padding: 16px; margin: 16px 0;">
            <p style="margin: 0 0 8px 0; font-size: 14px;"><strong>Student Name:</strong> ${studentName}</p>
            <p style="margin: 0 0 8px 0; font-size: 14px;"><strong>Student ID:</strong> #${studentId}</p>
            <p style="margin: 0 0 8px 0; font-size: 14px;"><strong>Date Requested:</strong> ${date}</p>
            <p style="margin: 0; font-size: 14px;"><strong>Fields Requested:</strong><br><span style="color: #475569; white-space: pre-wrap;">${fields}</span></p>
          </div>
          <div style="margin-top: 24px; text-align: center;">
            <a href="${portalLink}" style="background: #003399; color: #ffffff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 14px; display: inline-block;">
              Open Registrar Portal
            </a>
          </div>
        `),
        text: `Record Verification Request for ${studentName} (#${studentId})\nDate: ${date}\nFields: ${fields}\n\nReview at: ${portalLink}`,
      };
    }

    // 4. candidacy_submitted
    case 'candidacy_submitted': {
      const studentName = data.student_name || 'Candidate';
      const position = data.position || 'Student Council Officer';
      const party = data.party || 'Independent';
      const studentId = data.student_id || '';
      const date = data.submission_date || data.date || new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
      const portalLink = data.portal_link || 'https://mma-ems.vercel.app';

      return {
        subject: `Candidacy Application Received — ${position}`,
        html: wrapTemplate(`
          <div style="background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 8px; padding: 16px; margin-bottom: 20px;">
            <h2 style="margin: 0; color: #065f46; font-size: 18px; font-weight: 700;">Application Successfully Received</h2>
            <p style="margin: 4px 0 0 0; color: #047857; font-size: 13px;">Your application has been logged into the CeSA election system.</p>
          </div>
          <p style="margin: 0 0 16px 0; color: #334155;">
            Hello <strong>${studentName}</strong>, thank you for stepping forward to serve Mindanao Mission Academy. Here are your submission details:
          </p>
          <table style="width: 100%; border-collapse: collapse; margin: 16px 0; background: #f8fafc; border-radius: 8px; border: 1px solid #e2e8f0;">
            ${studentId ? `<tr><td style="padding: 10px 14px; font-size: 13px; font-weight: 600; color: #64748b; border-bottom: 1px solid #e2e8f0;">Student ID</td><td style="padding: 10px 14px; font-size: 14px; font-weight: 700; color: #0f172a; border-bottom: 1px solid #e2e8f0;">#${studentId}</td></tr>` : ''}
            <tr><td style="padding: 10px 14px; font-size: 13px; font-weight: 600; color: #64748b; border-bottom: 1px solid #e2e8f0;">Position</td><td style="padding: 10px 14px; font-size: 14px; font-weight: 700; color: #003399; border-bottom: 1px solid #e2e8f0;">${position}</td></tr>
            <tr><td style="padding: 10px 14px; font-size: 13px; font-weight: 600; color: #64748b; border-bottom: 1px solid #e2e8f0;">Party</td><td style="padding: 10px 14px; font-size: 14px; font-weight: 700; color: #0f172a; border-bottom: 1px solid #e2e8f0;">${party}</td></tr>
            <tr><td style="padding: 10px 14px; font-size: 13px; font-weight: 600; color: #64748b;">Submitted On</td><td style="padding: 10px 14px; font-size: 14px; font-weight: 600; color: #0f172a;">${date}</td></tr>
          </table>
          <p style="margin: 16px 0 0 0; font-size: 14px; color: #475569;">
            <strong>Next Steps:</strong> The CeSA Election Committee will verify your academic and behavioral standing. You can track your application status anytime via the student portal.
          </p>
          <div style="margin-top: 24px; text-align: center;">
            <a href="${portalLink}" style="background: #003399; color: #ffffff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 14px; display: inline-block;">
              Track Application Status
            </a>
          </div>
        `),
        text: `Hello ${studentName},\n\nYour candidacy application for ${position} (${party}) was received on ${date}.\n\nThe election committee will review your application. Check status at: ${portalLink}`,
      };
    }

    // 5. candidacy_result
    case 'candidacy_result': {
      const studentName = data.student_name || 'Candidate';
      const position = data.position || 'Student Council Officer';
      const party = data.party || 'Independent';
      const status = (data.status || 'approved').toLowerCase();
      const isApproved = status === 'approved';
      const reviewerName = data.reviewer_name || 'CeSA Election Committee';
      const reviewerNote = data.reviewer_note || data.reason || '';
      const portalLink = data.portal_link || 'https://mma-ems.vercel.app';

      return {
        subject: `Candidacy Application Status: ${isApproved ? 'Approved' : 'Declined'} — ${position}`,
        html: wrapTemplate(`
          <div style="background: ${isApproved ? '#ecfdf5' : '#fef2f2'}; border: 1px solid ${isApproved ? '#a7f3d0' : '#fecaca'}; border-radius: 8px; padding: 18px; margin-bottom: 20px; text-align: center;">
            <h2 style="margin: 0; color: ${isApproved ? '#065f46' : '#991b1b'}; font-size: 20px; font-weight: 800;">
              ${isApproved ? '🎉 Application Approved' : 'Application Status Update: Declined'}
            </h2>
            <p style="margin: 6px 0 0 0; color: ${isApproved ? '#047857' : '#b91c1c'}; font-size: 14px; font-weight: 600;">
              ${isApproved ? 'Congratulations! You are officially on the election ballot.' : 'Thank you for your interest in serving CeSA.'}
            </p>
          </div>
          <p style="margin: 0 0 16px 0; color: #334155;">
            Hello <strong>${studentName}</strong>, the review for your application as <strong>${position}</strong> (${party}) has concluded:
          </p>
          <div style="background: #f8fafc; border-radius: 8px; border: 1px solid #e2e8f0; padding: 16px; margin: 16px 0;">
            <p style="margin: 0 0 8px 0; font-size: 14px;"><strong>Decision:</strong> <span style="font-weight: 700; color: ${isApproved ? '#059669' : '#dc2626'}; text-transform: uppercase;">${status}</span></p>
            <p style="margin: 0 0 8px 0; font-size: 14px;"><strong>Reviewed By:</strong> ${reviewerName}</p>
            ${reviewerNote ? `<p style="margin: 0; font-size: 14px;"><strong>Committee Remarks:</strong><br><span style="color: #475569; font-style: italic;">"${reviewerNote}"</span></p>` : ''}
          </div>
          ${isApproved ? `
            <p style="margin: 16px 0 0 0; font-size: 14px; color: #334155;">
              Please prepare your campaign materials in accordance with the official MMA CeSA campaign guidelines. Best of luck!
            </p>
          ` : `
            <p style="margin: 16px 0 0 0; font-size: 14px; color: #64748b;">
              If you have any questions or would like to request clarification, please reach out to the CeSA Election Committee.
            </p>
          `}
          <div style="margin-top: 24px; text-align: center;">
            <a href="${portalLink}" style="background: #003399; color: #ffffff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 14px; display: inline-block;">
              View in CeSA Portal
            </a>
          </div>
        `),
        text: `Hello ${studentName},\n\nYour application for ${position} (${party}) has been ${status.toUpperCase()}.\nReviewed by: ${reviewerName}\n${reviewerNote ? `Remarks: ${reviewerNote}\n` : ''}\nPortal: ${portalLink}`,
      };
    }

    // 6. teacher_recommendation
    case 'teacher_recommendation': {
      const studentName = data.student_name || 'Student';
      const teacherName = data.teacher_name || 'Faculty Member';
      const remarks = data.remarks || data.message || '';
      const date = data.date || new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
      const portalLink = data.portal_link || 'https://mma-ems.vercel.app';

      return {
        subject: `New Teacher Recommendation Submitted — ${teacherName}`,
        html: wrapTemplate(`
          <h2 style="margin: 0 0 16px 0; color: #003399; font-size: 18px; font-weight: 700;">Teacher Recommendation Received</h2>
          <p style="margin: 0 0 16px 0; color: #334155;">
            Hello <strong>${studentName}</strong>, <strong>${teacherName}</strong> has submitted an official recommendation on your behalf for your CeSA candidacy application:
          </p>
          <div style="background: #f8fafc; border-left: 4px solid #003399; border-radius: 4px; padding: 16px; margin: 20px 0;">
            <p style="margin: 0 0 8px 0; font-size: 13px; color: #64748b; font-weight: 600;">Recommendation Remarks • ${date}</p>
            <p style="margin: 0; font-size: 14px; color: #1e293b; font-style: italic; line-height: 1.6;">
              "${remarks || 'Highly recommended for student leadership.'}"
            </p>
          </div>
          <div style="margin-top: 24px; text-align: center;">
            <a href="${portalLink}" style="background: #003399; color: #ffffff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 14px; display: inline-block;">
              View in Your Student Profile
            </a>
          </div>
        `),
        text: `Hello ${studentName},\n\n${teacherName} submitted a recommendation for you on ${date}:\n\n"${remarks}"\n\nView at: ${portalLink}`,
      };
    }

    // 7. party_application
    case 'party_application': {
      const presidentName = data.president_name || 'Party Leader';
      const partyName = data.party_name || 'Party';
      const applicantName = data.applicant_name || 'Applicant';
      const applicantPosition = data.applicant_position || 'Member';
      const applicantGrade = data.applicant_grade || '';
      const date = data.date || new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
      const portalLink = data.portal_link || 'https://mma-ems.vercel.app';

      return {
        subject: `[Party Alert] New Member Application for ${partyName} — ${applicantName}`,
        html: wrapTemplate(`
          <div style="border-left: 4px solid #7c3aed; padding-left: 16px; margin-bottom: 20px;">
            <h2 style="margin: 0; color: #6d28d9; font-size: 18px; font-weight: 700;">New Party Member Application</h2>
            <p style="margin: 4px 0 0 0; color: #64748b; font-size: 13px;">Received on ${date}</p>
          </div>
          <p style="margin: 0 0 16px 0; color: #334155;">
            Hello <strong>${presidentName}</strong>, a student has applied to join your party (<strong>${partyName}</strong>) for the upcoming election:
          </p>
          <table style="width: 100%; border-collapse: collapse; margin: 16px 0; background: #f8fafc; border-radius: 8px; border: 1px solid #e2e8f0;">
            <tr><td style="padding: 10px 14px; font-size: 13px; font-weight: 600; color: #64748b; border-bottom: 1px solid #e2e8f0; width: 35%;">Applicant</td><td style="padding: 10px 14px; font-size: 14px; font-weight: 700; color: #0f172a; border-bottom: 1px solid #e2e8f0;">${applicantName}</td></tr>
            <tr><td style="padding: 10px 14px; font-size: 13px; font-weight: 600; color: #64748b; border-bottom: 1px solid #e2e8f0;">Position Desired</td><td style="padding: 10px 14px; font-size: 14px; font-weight: 700; color: #003399; border-bottom: 1px solid #e2e8f0;">${applicantPosition}</td></tr>
            ${applicantGrade ? `<tr><td style="padding: 10px 14px; font-size: 13px; font-weight: 600; color: #64748b;">Grade Level</td><td style="padding: 10px 14px; font-size: 14px; font-weight: 600; color: #0f172a;">${applicantGrade}</td></tr>` : ''}
          </table>
          <p style="margin: 16px 0 0 0; font-size: 14px; color: #475569;">
            As the presidential candidate/leader of <strong>${partyName}</strong>, you can review and accept or decline this application in your party management dashboard.
          </p>
          <div style="margin-top: 24px; text-align: center;">
            <a href="${portalLink}" style="background: #7c3aed; color: #ffffff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 14px; display: inline-block;">
              Review Application in Portal
            </a>
          </div>
        `),
        text: `Hello ${presidentName},\n\n${applicantName} has applied to join ${partyName} as ${applicantPosition} (${applicantGrade}).\nDate: ${date}\n\nReview at: ${portalLink}`,
      };
    }

    // 8. record_fulfillment
    case 'record_fulfillment': {
      const studentName = data.student_name || 'Student';
      const completionDate = data.completion_date || new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
      const portalLink = data.portal_link || 'https://mma-ems.vercel.app';

      return {
        subject: `Record Verification Completed — CeSA Election Portal`,
        html: wrapTemplate(`
          <div style="background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 8px; padding: 16px; margin-bottom: 20px;">
            <h2 style="margin: 0; color: #065f46; font-size: 18px; font-weight: 700;">Records Successfully Verified</h2>
            <p style="margin: 4px 0 0 0; color: #047857; font-size: 13px;">Your official academic and enrollment records have been updated by the Registrar.</p>
          </div>
          <p style="margin: 0 0 16px 0; color: #334155;">
            Hello <strong>${studentName}</strong>, the Registrar has fulfilled your record verification request on <strong>${completionDate}</strong>.
          </p>
          <p style="margin: 0 0 16px 0; color: #334155;">
            Your updated grades and credentials are now reflected in your candidacy profile. You may proceed with filing or reviewing your application.
          </p>
          <div style="margin-top: 24px; text-align: center;">
            <a href="${portalLink}" style="background: #003399; color: #ffffff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 14px; display: inline-block;">
              View Candidacy Profile
            </a>
          </div>
        `),
        text: `Hello ${studentName},\n\nThe Registrar has verified and updated your records on ${completionDate}.\n\nYou can view your updated profile at: ${portalLink}`,
      };
    }

    // 9. election_announcement
    case 'election_announcement': {
      const title = data.title || 'CeSA Election Announcement';
      const electionName = data.election_name || 'Central Student Assembly Elections';
      const phase = data.phase || '';
      const message = data.message || '';
      const dates = data.dates || '';
      const portalLink = data.portal_link || 'https://mma-ems.vercel.app';

      return {
        subject: `[CeSA Official Notice] ${title}`,
        html: wrapTemplate(`
          <div style="background: linear-gradient(135deg, #003399 0%, #002266 100%); border-radius: 8px; padding: 20px; margin-bottom: 20px; text-align: center; color: #ffffff;">
            <span style="font-size: 11px; text-transform: uppercase; letter-spacing: 2px; color: #FFCC33; font-weight: 700;">Official Election Notice</span>
            <h2 style="margin: 8px 0 0 0; color: #ffffff; font-size: 20px; font-weight: 800;">${title}</h2>
          </div>
          <p style="margin: 0 0 16px 0; color: #334155; font-size: 15px; line-height: 1.6;">
            <strong>Mindanao Mission Academy</strong> announces the schedule and status for <strong>${electionName}</strong>:
          </p>
          <div style="background: #f8fafc; border-left: 4px solid #003399; border-radius: 4px; padding: 16px; margin: 20px 0;">
            <p style="margin: 0; color: #1e293b; font-size: 14px; line-height: 1.6; white-space: pre-wrap;">${message}</p>
            ${dates ? `<div style="margin-top: 12px; padding-top: 12px; border-top: 1px dashed #cbd5e1; font-size: 13px; color: #475569;"><strong>Key Dates:</strong><br>${dates}</div>` : ''}
          </div>
          <div style="margin-top: 24px; text-align: center;">
            <a href="${portalLink}" style="background: #003399; color: #ffffff; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 14px; display: inline-block;">
              Open CeSA Portal
            </a>
          </div>
        `),
        text: `${title}\n\n${electionName}\n\n${message}\n\n${dates ? `Dates: ${dates}\n\n` : ''}Portal: ${portalLink}`,
      };
    }

    // 10. account_credentials (New Student Account Created)
    case 'account_credentials': {
      const studentName = data.student_name || data.name || 'Student';
      const studentId = data.student_id || data.identifier || '';
      const password = data.password || data.student_id || '';
      const portalLink = data.portal_link || 'https://mma-ems.vercel.app';

      return {
        subject: `Your CeSA Student Account Credentials — Mindanao Mission Academy`,
        html: wrapTemplate(`
          <div style="background: linear-gradient(135deg, #003399 0%, #0044CC 100%); border-radius: 8px; padding: 20px; margin-bottom: 20px; text-align: center; color: #ffffff;">
            <span style="font-size: 11px; text-transform: uppercase; letter-spacing: 2px; color: #FFCC33; font-weight: 700;">Welcome to CeSA</span>
            <h2 style="margin: 8px 0 0 0; color: #ffffff; font-size: 20px; font-weight: 800;">Your Account Has Been Created</h2>
          </div>
          <p style="margin: 0 0 16px 0; color: #334155; font-size: 15px; line-height: 1.6;">
            Hello <strong>${studentName}</strong>, your student voter account has been registered for the Mindanao Mission Academy Central Student Assembly (CeSA) Election System.
          </p>
          <p style="margin: 0 0 16px 0; color: #334155; font-size: 14px;">
            Here are your official login credentials:
          </p>
          <div style="background-color: #f8fafc; border: 2px solid #e2e8f0; border-radius: 12px; padding: 20px; margin: 20px 0;">
            <table style="width: 100%; border-collapse: collapse;">
              <tr>
                <td style="padding: 8px 0; font-size: 13px; font-weight: 600; color: #64748b; width: 45%;">Student ID / Username:</td>
                <td style="padding: 8px 0; font-size: 15px; font-weight: 700; color: #003399; font-family: monospace;">${studentId}</td>
              </tr>
              <tr>
                <td style="padding: 8px 0; font-size: 13px; font-weight: 600; color: #64748b;">Temporary Password:</td>
                <td style="padding: 8px 0; font-size: 15px; font-weight: 700; color: #0f172a; font-family: monospace;">${password}</td>
              </tr>
            </table>
          </div>
          <div style="background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; padding: 12px 16px; margin: 16px 0; font-size: 13px; color: #92400e;">
            🔒 <strong>Security Tip:</strong> Please log in and change your password in your profile settings upon your first login.
          </div>
          <div style="margin-top: 24px; text-align: center;">
            <a href="${portalLink}" style="background: #003399; color: #ffffff; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 14px; display: inline-block;">
              Log In to CeSA Portal
            </a>
          </div>
        `),
        text: `Hello ${studentName},\n\nYour CeSA account has been created.\n\nStudent ID: ${studentId}\nPassword: ${password}\n\nLog in at: ${portalLink}`,
      };
    }

    // 10b. subadmin_credentials (New Sub-Admin Account Created)
    case 'subadmin_credentials': {
      const subAdminName = data.subadmin_name || data.name || 'Administrator';
      const role = data.role || 'Sub-Admin';
      const loginEmail = data.email || '';
      const password = data.password || '';
      const assignment = data.assignment || '';
      const portalLink = data.portal_link || 'https://mma-ems.online';

      return {
        subject: `Your CeSA ${role} Account Credentials — Mindanao Mission Academy`,
        html: wrapTemplate(`
          <div style="background: linear-gradient(135deg, #003399 0%, #0044CC 100%); border-radius: 8px; padding: 20px; margin-bottom: 20px; text-align: center; color: #ffffff;">
            <span style="font-size: 11px; text-transform: uppercase; letter-spacing: 2px; color: #FFCC33; font-weight: 700;">Welcome to CeSA</span>
            <h2 style="margin: 8px 0 0 0; color: #ffffff; font-size: 20px; font-weight: 800;">Your Administrative Account Is Ready</h2>
          </div>
          <p style="margin: 0 0 16px 0; color: #334155; font-size: 15px; line-height: 1.6;">
            Hello <strong>${subAdminName}</strong>, an administrative account (<strong>${role}</strong>) has been created for you on the Mindanao Mission Academy Central Student Assembly (CeSA) Election System.
          </p>
          <p style="margin: 0 0 16px 0; color: #334155; font-size: 14px;">
            Here are your official portal login credentials:
          </p>
          <div style="background-color: #f8fafc; border: 2px solid #e2e8f0; border-radius: 12px; padding: 20px; margin: 20px 0;">
            <table style="width: 100%; border-collapse: collapse;">
              <tr>
                <td style="padding: 8px 0; font-size: 13px; font-weight: 600; color: #64748b; width: 45%;">Role / Position:</td>
                <td style="padding: 8px 0; font-size: 14px; font-weight: 700; color: #003399;">${role}</td>
              </tr>
              ${assignment ? `
              <tr>
                <td style="padding: 8px 0; font-size: 13px; font-weight: 600; color: #64748b;">Assignment:</td>
                <td style="padding: 8px 0; font-size: 14px; font-weight: 600; color: #334155;">${assignment}</td>
              </tr>` : ''}
              <tr>
                <td style="padding: 8px 0; font-size: 13px; font-weight: 600; color: #64748b;">Login Email:</td>
                <td style="padding: 8px 0; font-size: 15px; font-weight: 700; color: #003399; font-family: monospace;">${loginEmail}</td>
              </tr>
              <tr>
                <td style="padding: 8px 0; font-size: 13px; font-weight: 600; color: #64748b;">Temporary Password:</td>
                <td style="padding: 8px 0; font-size: 15px; font-weight: 700; color: #0f172a; font-family: monospace;">${password}</td>
              </tr>
            </table>
          </div>
          <div style="background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; padding: 12px 16px; margin: 16px 0; font-size: 13px; color: #92400e;">
            🔒 <strong>Security Tip:</strong> For administrative account security, please log in and change your password in your Account Settings upon your first login.
          </div>
          <div style="margin-top: 24px; text-align: center;">
            <a href="${portalLink}" style="background: #003399; color: #ffffff; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 14px; display: inline-block;">
              Log In to CeSA Portal
            </a>
          </div>
        `),
        text: `Hello ${subAdminName},\n\nYour CeSA ${role} account has been created.\n\nRole: ${role}${assignment ? `\nAssignment: ${assignment}` : ''}\nLogin Email: ${loginEmail}\nTemporary Password: ${password}\n\nLog in at: ${portalLink}`,
      };
    }

    // Fallback/Generic
    default: {
      const subject = data.subject || 'Notification from Mindanao Mission Academy CeSA';
      const message = data.message || data.body || 'You have a new notification from the MMA CeSA Election Management System.';
      return {
        subject,
        html: wrapTemplate(`
          <h2 style="margin: 0 0 16px 0; color: #003399; font-size: 18px; font-weight: 700;">Notice from CeSA</h2>
          <p style="margin: 0; color: #334155; line-height: 1.6; white-space: pre-wrap;">${message}</p>
        `),
        text: `${subject}\n\n${message}\n\nMindanao Mission Academy CeSA`,
      };
    }
  }
}

// ── Edge Function Handler ────────────────────────────────────────

Deno.serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    if (req.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Method not allowed. Use POST.' }), {
        status: 405,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const payload = await req.json();
    const { to, type, data } = payload;

    if (!to) {
      return new Response(JSON.stringify({ error: 'Missing required field: "to"' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!type) {
      return new Response(JSON.stringify({ error: 'Missing required field: "type"' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Build recipient address array (supports string, comma-separated string, or array)
    let recipients: string[] = [];
    if (Array.isArray(to)) {
      recipients = to.map((e: any) => String(e).trim()).filter(Boolean);
    } else if (typeof to === 'string') {
      recipients = to.split(',').map(e => e.trim()).filter(Boolean);
    }

    if (recipients.length === 0) {
      return new Response(JSON.stringify({ error: 'No valid recipient email addresses provided.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const emailContent = buildEmail(type, data || {});

    const sesClient = getSESClient();

    // Send to each recipient individually so one failing address doesn't block the rest
    const results = await Promise.allSettled(
      recipients.map(async (recipient) => {
        const command = new SendEmailCommand({
          Source: SENDER,
          Destination: {
            ToAddresses: [recipient],
          },
          Message: {
            Subject: {
              Data: emailContent.subject,
              Charset: 'UTF-8',
            },
            Body: {
              Html: {
                Data: emailContent.html,
                Charset: 'UTF-8',
              },
              Text: {
                Data: emailContent.text,
                Charset: 'UTF-8',
              },
            },
          },
        });
        const res = await sesClient.send(command);
        return { recipient, messageId: res.MessageId };
      })
    );

    const successful = results
      .filter((r): r is PromiseFulfilledResult<{ recipient: string; messageId: string | undefined }> => r.status === 'fulfilled')
      .map(r => r.value);
    const failed = results
      .filter((r): r is PromiseRejectedResult => r.status === 'rejected')
      .map(r => r.reason?.message || String(r.reason));

    console.log(`[SES Result] Sent "${type}" to ${successful.length}/${recipients.length} recipients.`);

    return new Response(JSON.stringify({
      success: successful.length > 0,
      sentCount: successful.length,
      successful,
      failed,
      type,
    }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error: any) {
    console.error('[SES Error]', error);
    return new Response(JSON.stringify({
      error: error.message || 'Failed to send email through Amazon SES.',
      details: String(error),
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
