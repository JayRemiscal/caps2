import emailjs from '@emailjs/browser';

// TODO: Replace these with your actual EmailJS credentials
const EMAILJS_SERVICE_ID = 'service_ytqhryj' as string;
const EMAILJS_TEMPLATE_ID = 'template_lb0l0js' as string;
const EMAILJS_CREDENTIALS_TEMPLATE_ID = 'template_wj0z95k' as string;
const EMAILJS_PUBLIC_KEY = '7oMmaRxthWwpjx4XC' as string;

export const emailService = {
  sendOTP: async (email: string, otp: string, studentName: string) => {
    try {
      if (EMAILJS_SERVICE_ID === 'YOUR_SERVICE_ID' || EMAILJS_TEMPLATE_ID === 'YOUR_TEMPLATE_ID') {
        console.warn('⚠️ EmailJS not fully configured! Stubbing OTP sending.');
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

  sendCredentials: async (email: string, studentName: string, identifier: string, password?: string) => {
    try {
      if (EMAILJS_SERVICE_ID === 'YOUR_SERVICE_ID' || EMAILJS_CREDENTIALS_TEMPLATE_ID === 'YOUR_CREDENTIALS_TEMPLATE_ID') {
        console.warn('⚠️ EmailJS credentials template not fully configured! Stubbing sending.');
        console.warn(`[STUB] Simulated Credentials Email for ${email}: ID=${identifier}`);
        await new Promise(r => setTimeout(r, 800));
        return true;
      }

      const templateParams = {
        to_email: email,
        student_name: studentName, // Template Variable: {{student_name}}
        student_id: identifier,     // Template Variable: {{student_id}}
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
  }
};
