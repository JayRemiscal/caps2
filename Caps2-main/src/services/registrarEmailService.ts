import emailjs from '@emailjs/browser';

// TODO: Replace these with your NEW EmailJS account credentials for the registrar
const EMAILJS_SERVICE_ID = 'service_qrdmo0j' as string; // e.g. service_xxxxxx
const EMAILJS_REGISTRAR_TEMPLATE_ID = 'template_0b1bany' as string;
const EMAILJS_PUBLIC_KEY = 'NOv1jzO1AAN41Rvvp' as string;

export const registrarEmailService = {
  sendRegistrarAlert: async (studentName: string, studentId: string, gradeLevel: string, section: string, notes: string = '') => {
    try {
      if (EMAILJS_SERVICE_ID === 'YOUR_NEW_SERVICE_ID' || EMAILJS_PUBLIC_KEY === 'YOUR_NEW_PUBLIC_KEY') {
        console.warn('⚠️ Registrar EmailJS not fully configured! Please add your Service ID and Public Key to registrarEmailService.ts. Stubbing sending.');
        console.warn(`[STUB] Simulated Registrar Alert for ${studentName}`);
        await new Promise(r => setTimeout(r, 800));
        return true;
      }

      const templateParams = {
        student_name: studentName,
        registrar_team: 'Admin/Registrar Team',
        student_id: studentId,
        date: new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
        fields_to_update: 'GWA, Behavior Grade, Religion, Baptized status, Transferee status' + (notes ? `\n\nAdditional Notes from student:\n${notes}` : ''),
        portal_name: 'CeSA Election Management System',
        portal_link: 'https://mma-ems.vercel.app',
        to_email: 'ivancarl.graciano@msunaawan.edu.ph', // Mapped to {{to_email}} in the EmailJS template
        reply_to: 'admin@school.edu'
      };

      await emailjs.send(
        EMAILJS_SERVICE_ID,
        EMAILJS_REGISTRAR_TEMPLATE_ID,
        templateParams,
        EMAILJS_PUBLIC_KEY
      );

      return true;
    } catch (error: any) {
      console.error('Failed to send registrar alert email:', error);
      const msg = error?.text || error?.message || 'Unknown EmailJS error';
      throw new Error(msg);
    }
  }
};
