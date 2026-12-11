import { supabase } from '../lib/supabase';

export type ElectionEmailType =
  | 'voting_otp'
  | 'admin_notification'
  | 'grade_request'
  | 'record_fulfillment'
  | 'candidacy_submitted'
  | 'candidacy_result'
  | 'teacher_recommendation'
  | 'party_application'
  | 'election_announcement'
  | 'account_credentials'
  | 'subadmin_credentials'
  | 'password_reset_request'
  | 'password_reset_completed'
  | 'subadmin_password_reset_request'
  | 'subadmin_password_reset_completed'
  | 'general';

/**
 * Invokes the Supabase Edge Function 'send-election-email' powered by Amazon SES.
 */
export async function sendElectionEmail(
  to: string | string[],
  type: ElectionEmailType,
  data: Record<string, any> = {}
) {
  try {
    const { data: responseData, error } = await supabase.functions.invoke('send-election-email', {
      body: { to, type, data }
    });

    if (error) {
      console.error(`[emailService] Failed sending "${type}" email to`, to, error);
      throw error;
    }

    return responseData;
  } catch (err: any) {
    console.error(`[emailService] Edge function invocation error:`, err);
    throw new Error(err?.message || 'Failed to send election email through Amazon SES.');
  }
}

export const emailService = {
  /**
   * 1. Voting One-Time Passcode (OTP)
   */
  sendOTP: async (email: string, otp: string, studentName: string, electionName?: string) => {
    return sendElectionEmail(email, 'voting_otp', {
      voter_name: studentName,
      student_name: studentName,
      passcode: otp,
      otp: otp,
      election_name: electionName || 'Student Council Election',
      expiration_time: '10 minutes',
      portal_link: 'https://mma-ems.online'
    });
  },

  /**
   * 2. Admin Alert on New Candidacy Application
   */
  sendAdminAlert: async (studentName: string, position: string, party: string, date?: string, toEmail?: string) => {
    const targetEmail = toEmail || 'jay.remiscal@msunaawan.edu.ph';
    return sendElectionEmail(targetEmail, 'admin_notification', {
      student_name: studentName,
      position,
      party: party || 'Independent',
      date: date || new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
      portal_link: 'https://mma-ems.online'
    });
  },

  /**
   * 3. Student Grade / Record Verification Request to Registrar
   * Sent to ALL accounts with role 'registrar'.
   */
  sendRegistrarAlert: async (studentName: string, studentId: string, gradeLevel: string, section: string, notes: string = '') => {
    let registrarEmails: string[] = [];
    try {
      const { authService } = await import('./authService');
      const allSubAdmins = await authService.getAllSubAdmins(true);
      registrarEmails = allSubAdmins
        .filter(a => a.role?.toLowerCase() === 'registrar' && a.email && a.email.trim() !== '')
        .map(a => a.email!.trim());
    } catch (fetchErr) {
      console.error('[emailService] Failed to fetch registrar emails from DB, using fallback:', fetchErr);
    }

    if (registrarEmails.length === 0) {
      // Fallback registrar emails (only registrars, never admin)
      registrarEmails = [
        'abestaf2@gmail.com',
        'rene@mma.com',
        'ivan.lantape@gmail.com',
        'pyap720@gmail.com'
      ];
    }

    const uniqueRegistrars = Array.from(new Set(registrarEmails));

    return sendElectionEmail(uniqueRegistrars, 'grade_request', {
      student_name: studentName,
      student_id: studentId,
      grade_level: gradeLevel,
      section: section,
      fields_to_update: 'GWA, Behavior Grade, Religion, Baptized status, Transferee status' + (notes ? `\n\nAdditional Notes from student:\n${notes}` : ''),
      notes: notes,
      date: new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
      portal_name: 'CeSA Election Management System',
      portal_link: 'https://mma-ems.online'
    });
  },

  /**
   * 4. Candidacy Application Submission Confirmation to Student
   */
  sendCandidacySubmitted: async (email: string, studentName: string, studentId: string, position: string, party: string) => {
    if (!email) return false;
    return sendElectionEmail(email, 'candidacy_submitted', {
      student_name: studentName,
      student_id: studentId,
      position,
      party: party || 'Independent',
      submission_date: new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
      portal_link: 'https://mma-ems.online'
    });
  },

  /**
   * 5. Candidacy Application Result Notification (Approved / Declined)
   */
  sendCandidacyResult: async (
    email: string,
    studentName: string,
    position: string,
    party: string,
    status: 'approved' | 'rejected' | 'declined',
    reviewerName?: string,
    reviewerNote?: string
  ) => {
    if (!email) return false;
    return sendElectionEmail(email, 'candidacy_result', {
      student_name: studentName,
      position,
      party: party || 'Independent',
      status,
      reviewer_name: reviewerName || 'CeSA Election Committee',
      reviewer_note: reviewerNote || '',
      portal_link: 'https://mma-ems.online'
    });
  },

  /**
   * 6. Teacher Recommendation Notification to Student
   */
  sendTeacherRecommendationAlert: async (
    email: string,
    studentName: string,
    teacherName: string,
    remarks: string
  ) => {
    if (!email) return false;
    return sendElectionEmail(email, 'teacher_recommendation', {
      student_name: studentName,
      teacher_name: teacherName,
      remarks,
      date: new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
      portal_link: 'https://mma-ems.online'
    });
  },

  /**
   * 7. Party Member Application Notification to Party President
   */
  sendPartyApplicationAlert: async (
    presidentEmail: string,
    presidentName: string,
    partyName: string,
    applicantName: string,
    applicantPosition: string,
    applicantGrade?: string
  ) => {
    if (!presidentEmail) return false;
    return sendElectionEmail(presidentEmail, 'party_application', {
      president_name: presidentName,
      party_name: partyName,
      applicant_name: applicantName,
      applicant_position: applicantPosition,
      applicant_grade: applicantGrade || '',
      date: new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
      portal_link: 'https://mma-ems.online'
    });
  },

  /**
   * 8. Student Fulfillment Alert (When Registrar completes records)
   */
  sendStudentFulfillmentAlert: async (studentEmail: string, studentName: string) => {
    if (!studentEmail) return false;
    return sendElectionEmail(studentEmail, 'record_fulfillment', {
      student_name: studentName,
      completion_date: new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
      portal_link: 'https://mma-ems.online'
    });
  },

  /**
   * 9. Election Configured / Started Announcement Alert
   */
  sendElectionAnnouncement: async (
    recipientEmail: string | string[],
    title: string,
    message: string,
    electionName: string,
    phase: string,
    dates?: string
  ) => {
    if (!recipientEmail || (Array.isArray(recipientEmail) && recipientEmail.length === 0)) return false;
    return sendElectionEmail(recipientEmail, 'election_announcement', {
      title,
      message,
      election_name: electionName,
      phase,
      dates,
      portal_link: 'https://mma-ems.online'
    });
  },

  /**
   * 9b. Broadcast Election Announcement to ALL accounts (Admin, Sub-Admins, and Students)
   */
  broadcastElectionAnnouncement: async (
    title: string,
    message: string,
    electionName: string,
    phase: string,
    dates?: string,
    adminEmail?: string
  ): Promise<{ total: number; sent: number }> => {
    try {
      const emailSet = new Set<string>();

      // 1. Admin Email(s)
      if (adminEmail && adminEmail.includes('@')) {
        emailSet.add(adminEmail.trim().toLowerCase());
      }
      emailSet.add('admin@mma.edu');
      emailSet.add('jay.remiscal@msunaawan.edu.ph');

      // 2. Sub-Admin Emails (Teachers, Registrar, Principal, Student Affairs)
      try {
        const { data: subAdmins, error: saErr } = await supabase
          .from('sub_admins')
          .select('email');
        if (!saErr && subAdmins) {
          for (const sa of subAdmins) {
            const em = (sa.email || '').trim().toLowerCase();
            if (em && em.includes('@')) {
              emailSet.add(em);
            }
          }
        }
      } catch (err) {
        console.warn('[emailService] Failed to fetch sub-admin emails for broadcast:', err);
      }

      // 3. Active Student Emails
      try {
        const { data: students, error: stErr } = await supabase
          .from('students')
          .select('email, status');
        if (!stErr && students) {
          for (const st of students) {
            if (st.status === 'inactive') continue;
            const em = (st.email || '').trim().toLowerCase();
            if (em && em.includes('@')) {
              emailSet.add(em);
            }
          }
        }
      } catch (err) {
        console.warn('[emailService] Failed to fetch student emails for broadcast:', err);
      }

      const recipients = Array.from(emailSet);
      console.log(`[emailService] Broadcasting election announcement to ${recipients.length} account(s):`, recipients);
      if (recipients.length === 0) return { total: 0, sent: 0 };

      // Dispatch in safe batches of 15 to stay within SES burst rate and avoid Edge Function timeouts
      const BATCH_SIZE = 15;
      let totalSent = 0;
      for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
        const batch = recipients.slice(i, i + BATCH_SIZE);
        try {
          await sendElectionEmail(batch, 'election_announcement', {
            title,
            message,
            election_name: electionName,
            phase,
            dates,
            portal_link: 'https://mma-ems.online'
          });
          totalSent += batch.length;
        } catch (batchErr) {
          console.error(`[emailService] Failed sending announcement email batch (${i} to ${i + batch.length}):`, batchErr);
        }
      }

      return { total: recipients.length, sent: totalSent };
    } catch (err) {
      console.error('[emailService] broadcastElectionAnnouncement error:', err);
      return { total: 0, sent: 0 };
    }
  },

  /**
   * 10. Student Account Creation & Credentials Email (SES)
   */
  sendCredentials: async (email: string, studentName: string, identifier: string, password?: string) => {
    if (!email) return false;
    return sendElectionEmail(email, 'account_credentials', {
      student_name: studentName,
      student_id: identifier,
      password: password || identifier,
      portal_link: 'https://mma-ems.online'
    });
  },

  /**
   * 10b. Sub-Admin Account Creation & Credentials Email (SES)
   */
  sendSubAdminCredentials: async (
    email: string,
    subAdminName: string,
    role: string,
    password: string,
    assignment?: string
  ) => {
    if (!email) return false;
    return sendElectionEmail(email, 'subadmin_credentials', {
      subadmin_name: subAdminName,
      name: subAdminName,
      role,
      email,
      password,
      assignment: assignment || '',
      portal_link: 'https://mma-ems.online'
    });
  },

  /**
   * 11. Student Password Reset Request to Registrar
   * Sent to ALL accounts with role 'registrar'.
   */
  sendPasswordResetRequestToRegistrar: async (
    studentName: string,
    studentId: string,
    gradeLevel?: string,
    section?: string,
    studentEmail?: string,
    notes?: string
  ) => {
    let registrarEmails: string[] = [];
    try {
      const { authService } = await import('./authService');
      const allSubAdmins = await authService.getAllSubAdmins(true);
      registrarEmails = allSubAdmins
        .filter(a => a.role?.toLowerCase() === 'registrar' && a.email && a.email.trim() !== '')
        .map(a => a.email!.trim());
    } catch (fetchErr) {
      console.error('[emailService] Failed to fetch registrar emails from DB, using fallback:', fetchErr);
    }

    if (registrarEmails.length === 0) {
      registrarEmails = [
        'abestaf2@gmail.com',
        'rene@mma.com',
        'ivan.lantape@gmail.com',
        'pyap720@gmail.com'
      ];
    }

    const uniqueRegistrars = Array.from(new Set(registrarEmails));

    const formattedMessage = [
      `A student has requested a password reset for their CeSA portal account:`,
      `• Student Name: ${studentName}`,
      `• Student ID: ${studentId}`,
      gradeLevel ? `• Grade Level: ${gradeLevel}` : '',
      section ? `• Section: ${section}` : '',
      studentEmail ? `• Registered Email: ${studentEmail}` : '',
      notes ? `• Student Notes: ${notes}` : '',
      ``,
      `Please log in to the CeSA Portal and navigate to "Password Management" to reset this student's password.`
    ].filter(Boolean).join('\n');

    return sendElectionEmail(uniqueRegistrars, 'password_reset_request', {
      student_name: studentName,
      student_id: studentId,
      grade_level: gradeLevel || 'N/A',
      section: section || 'N/A',
      email: studentEmail || 'N/A',
      notes: notes || '',
      date: new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
      subject: `[Password Reset Request] ${studentName} (#${studentId}) — CeSA Portal`,
      message: formattedMessage,
      portal_link: 'https://mma-ems.online'
    });
  },

  /**
   * Sends an automated email to a student when their password has been reset by the Registrar,
   * containing their student ID and new password credentials.
   */
  async sendPasswordResetConfirmationToStudent(
    studentName: string,
    studentId: string,
    studentEmail: string,
    newPassword: string
  ): Promise<any> {
    if (!studentEmail) {
      console.warn('[emailService] No email provided for student password reset confirmation.');
      return { success: false, reason: 'No email provided' };
    }

    const portalLink = 'https://mma-ems.online';
    const formattedMessage = [
      `Hello ${studentName},`,
      ``,
      `Your password for the Mindanao Mission Academy Central Student Assembly (CeSA) portal has been reset by the Registrar.`,
      ``,
      `Your updated login credentials:`,
      `• Student ID / Username: ${studentId}`,
      `• New Password: ${newPassword}`,
      ``,
      `You can log in to your portal here: ${portalLink}`,
      ``,
      `Security Tip: Default password for students is your Student ID. For security, you can change your password in your Profile Settings after signing in.`
    ].join('\n');

    return sendElectionEmail([studentEmail], 'password_reset_completed', {
      student_name: studentName,
      student_id: studentId,
      new_password: newPassword,
      email: studentEmail,
      date: new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
      subject: `[Password Reset Completed] Your CeSA Account Credentials — Mindanao Mission Academy`,
      message: formattedMessage,
      portal_link: portalLink
    });
  },

  /**
   * 12. Sub-Admin Password Reset Request to Main Admin
   * Sent to the main system administrator (e.g. jay.remiscal@msunaawan.edu.ph or admin email).
   */
  sendPasswordResetRequestToAdmin: async (
    subAdminName: string,
    subAdminRole: string,
    subAdminEmail: string,
    notes?: string
  ) => {
    let adminEmail = 'jay.remiscal@msunaawan.edu.ph';
    try {
      const { authService } = await import('./authService');
      const allSubAdmins = await authService.getAllSubAdmins(true);
      const mainAdmin = allSubAdmins.find(a => (a as any).role === 'admin' && a.email && a.email.trim() !== '');
      if (mainAdmin?.email) {
        adminEmail = mainAdmin.email.trim();
      }
    } catch (fetchErr) {
      console.warn('[emailService] Failed to fetch main admin email from DB, using fallback:', fetchErr);
    }

    const formattedMessage = [
      `A sub-administrator has requested a password reset for their CeSA portal account:`,
      `• Name: ${subAdminName}`,
      `• Role: ${subAdminRole}`,
      `• Registered Email: ${subAdminEmail}`,
      notes ? `• Reason / Notes: ${notes}` : '',
      ``,
      `Please log in to the CeSA Portal and navigate to "Password Management" to reset this administrator's credentials.`
    ].filter(Boolean).join('\n');

    return sendElectionEmail([adminEmail], 'subadmin_password_reset_request', {
      subadmin_name: subAdminName,
      name: subAdminName,
      role: subAdminRole,
      email: subAdminEmail,
      notes: notes || '',
      date: new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
      subject: `[Sub-Admin Password Reset Request] ${subAdminName} (${subAdminRole}) — CeSA Admin`,
      message: formattedMessage,
      portal_link: 'https://mma-ems.online'
    });
  },

  /**
   * 13. Sub-Admin Password Reset Completed Confirmation Email
   * Dispatches new password credentials directly to the sub-admin's registered email address.
   */
  sendPasswordResetConfirmationToSubAdmin: async (
    subAdminName: string,
    subAdminRole: string,
    subAdminEmail: string,
    newPassword: string
  ): Promise<any> => {
    if (!subAdminEmail) {
      console.warn('[emailService] No email provided for sub-admin password reset confirmation.');
      return { success: false, reason: 'No email provided' };
    }

    const portalLink = 'https://mma-ems.online';
    const formattedMessage = [
      `Hello ${subAdminName},`,
      ``,
      `Your password for the Mindanao Mission Academy Central Student Assembly (CeSA) administrative portal has been reset by the System Administrator.`,
      ``,
      `Your updated login credentials:`,
      `• Role / Position: ${subAdminRole}`,
      `• Login Email: ${subAdminEmail}`,
      `• New Password: ${newPassword}`,
      ``,
      `You can log in to your administrative portal here: ${portalLink}`,
      ``,
      `Security Tip: For security purposes, please change your password in your Account Settings after logging in.`
    ].join('\n');

    return sendElectionEmail([subAdminEmail], 'subadmin_password_reset_completed', {
      subadmin_name: subAdminName,
      name: subAdminName,
      role: subAdminRole,
      new_password: newPassword,
      email: subAdminEmail,
      date: new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
      subject: `[Password Reset Completed] Your CeSA Account Credentials — Mindanao Mission Academy`,
      message: formattedMessage,
      portal_link: portalLink
    });
  }
};
