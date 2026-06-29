import emailjs from '@emailjs/browser';

// TODO: Replace these with your actual EmailJS credentials for student fulfillment
const EMAILJS_SERVICE_ID = 'service_7tgr6ih' as string;
const EMAILJS_TEMPLATE_ID = 'template_4itk4jd' as string;
const EMAILJS_PUBLIC_KEY = 'b6kjn7Xs5YWEaLdWi' as string;

export const studentFulfillmentEmailService = {
  sendStudentFulfillmentAlert: async (studentEmail: string, studentName: string) => {
    try {
      if (EMAILJS_SERVICE_ID === 'service_xxxxx' || EMAILJS_TEMPLATE_ID === 'template_xxxxx') {
        console.warn('⚠️ Student Fulfillment EmailJS template not fully configured! Stubbing sending.');
        console.warn(`[STUB] Simulated Fulfillment Alert for ${studentName} (${studentEmail})`);
        await new Promise(r => setTimeout(r, 800));
        return true;
      }

      console.log(`[StudentFulfillmentEmail] Sending fulfillment alert to: ${studentEmail}`);

      const templateParams = {
        to_email: studentEmail,
        student_name: studentName,
        completion_date: new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
        portal_name: 'CeSA Election Management System',
        portal_link: 'https://mma-ems.vercel.app',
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
      console.error('Failed to send student fulfillment alert email:', error);
      const msg = error?.text || error?.message || 'Unknown EmailJS error';
      throw new Error(msg);
    }
  }
};
