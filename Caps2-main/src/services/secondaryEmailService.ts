import emailjs from '@emailjs/browser';

// TODO: Replace these with your actual EmailJS credentials for the different email account
const EMAILJS_SERVICE_ID = 'service_m2t0pzq' as string;
const EMAILJS_TEMPLATE_ID = 'template_07umjzl' as string;
const EMAILJS_CREDENTIALS_TEMPLATE_ID = 'template_07umjzl' as string;
const EMAILJS_ADMIN_ALERT_TEMPLATE_ID = 'template_pstkmyo' as string;
const EMAILJS_PUBLIC_KEY = 'T17_2_UcEwftBWcEN' as string;

export const secondaryEmailService = {
  sendOTP: async (email: string, otp: string, studentName: string) => {
    try {
      if (EMAILJS_SERVICE_ID === 'YOUR_SERVICE_ID' || EMAILJS_TEMPLATE_ID === 'YOUR_TEMPLATE_ID') {
        console.warn('⚠️ Secondary EmailJS not fully configured! Stubbing OTP sending.');
        console.warn(`[STUB] Simulated OTP for ${email}: ${otp}`);
        // Simulate a tiny delay
        await new Promise(r => setTimeout(r, 800));
        return true;
      }

      const templateParams = {
        to_email: email,
        voter_name: studentName,        // Matches {{voter_name}}
        passcode: otp,                  // Matches {{passcode}}
        election_name: 'Student Council Election', // Matches {{election_name}}
        'expiration time': '10',        // Matches {{expiration time}}
        MMA: 'MMA',                     // Matches {{MMA}}
        reply_to: 'admin@school.edu'
      };

      await emailjs.send(
        EMAILJS_SERVICE_ID,
        EMAILJS_TEMPLATE_ID,
        templateParams,
        EMAILJS_PUBLIC_KEY
      );

      return true;
    } catch (error: any) {
      console.error('Failed to send OTP email:', error);
      const msg = error?.text || error?.message || 'Unknown EmailJS error';
      throw new Error(msg);
    }
  },

  sendCredentials: async (email: string, adminName: string, identifier: string, password?: string) => {
    try {
      if (EMAILJS_SERVICE_ID === 'YOUR_SERVICE_ID' || EMAILJS_CREDENTIALS_TEMPLATE_ID === 'YOUR_CREDENTIALS_TEMPLATE_ID') {
        console.warn('⚠️ Secondary EmailJS credentials template not fully configured! Stubbing sending.');
        console.warn(`[STUB] Simulated Credentials Email for ${email}: ID=${identifier}`);
        await new Promise(r => setTimeout(r, 800));
        return true;
      }

      const templateParams = {
        to_email: email,
        admin_name: adminName,      // Template Variable: {{admin_name}}
        admin_email: identifier,    // Template Variable: {{admin_email}}
        password: password || identifier, // Template Variable: {{password}}
        EMS: 'CeSA Election Management System', // Template Variable: {{EMS}}
        reply_to: 'admin@school.edu'
      };

      await emailjs.send(
        EMAILJS_SERVICE_ID,
        EMAILJS_CREDENTIALS_TEMPLATE_ID,
        templateParams,
        EMAILJS_PUBLIC_KEY
      );

      return true;
    } catch (error: any) {
      console.error('Failed to send credentials email:', error);
      const msg = error?.text || error?.message || 'Unknown EmailJS error';
      throw new Error(msg);
    }
  },

  sendAdminAlert: async (studentName: string, position: string, party: string, date: string) => {
    try {
      const templateParams = {
        student_name: studentName,
        position: position,
        party: party,
        date: date,
        to_email: 'jay.remiscal@msunaawan.edu.ph', // Fallback in case your EmailJS "To Email" field expects a {{to_email}} variable
      };

      await emailjs.send(
        EMAILJS_SERVICE_ID,
        EMAILJS_ADMIN_ALERT_TEMPLATE_ID,
        templateParams,
        EMAILJS_PUBLIC_KEY
      );

      return true;
    } catch (error: any) {
      console.error('Failed to send admin alert email:', error);
      const msg = error?.text || error?.message || 'Unknown EmailJS error';
      throw new Error(msg);
    }
  }
};
