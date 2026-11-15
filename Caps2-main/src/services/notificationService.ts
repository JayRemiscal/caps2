import { supabase } from '../lib/supabase';

export const notificationService = {
  async getForRecipient(recipientType: 'teacher' | 'student' | 'admin', recipientId: string): Promise<any[]> {
    const { data, error } = await supabase
      .from('notifications').select('*')
      .or(`recipient_id.eq.${recipientId},recipient_id.eq.all`)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []).map(r => ({
      id: r.id,
      recipientType: r.recipient_type,
      recipientId: r.recipient_id,
      title: r.title,
      message: r.message,
      isRead: r.is_read,
      notificationType: r.notification_type,
      relatedId: r.related_id,
      createdAt: r.created_at,
    }));
  },

  async create(notif: any): Promise<void> {
    const { error } = await supabase.from('notifications').insert({
      id: notif.id,
      recipient_type: notif.recipientType,
      recipient_id: notif.recipientId,
      title: notif.title,
      message: notif.message,
      is_read: notif.isRead ?? false,
      notification_type: notif.notificationType ?? null,
      related_id: notif.relatedId ?? null,
    });
    if (error) throw error;
  },

  async markRead(id: string): Promise<void> {
    const { error } = await supabase.from('notifications').update({ is_read: true }).eq('id', id);
    if (error) throw error;
  },

  // Alias used by TeacherDashboard
  async markAsRead(id: string): Promise<void> {
    return this.markRead(id);
  },

  // Lookup by recipientId = studentId or email (for teachers)
  async getByRecipient(identifier: string): Promise<any[]> {
    const { data, error } = await supabase
      .from('notifications').select('*')
      .or(`recipient_id.eq.${identifier},recipient_id.eq.all`)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []).map(r => ({
      id: r.id,
      recipientType: r.recipient_type,
      recipientId: r.recipient_id,
      title: r.title,
      message: r.message,
      read: r.is_read,
      from: r.notification_type,
      createdAt: r.created_at,
    }));
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from('notifications').delete().eq('id', id);
    if (error) throw error;
  },

  /**
   * Broadcast a notification to all active students and faculty.
   */
  async broadcastToAll(title: string, message: string, notificationType: string = 'election_announcement'): Promise<void> {
    try {
      const now = Date.now();
      const rows: any[] = [
        // Broadcast anchor
        {
          id: `notif_all_${now}`,
          recipient_type: 'student',
          recipient_id: 'all',
          title,
          message,
          is_read: false,
          notification_type: notificationType,
        }
      ];

      // Fetch active students
      const { data: students } = await supabase
        .from('students')
        .select('student_id')
        .eq('status', 'active');

      if (students && students.length > 0) {
        for (let i = 0; i < students.length; i++) {
          rows.push({
            id: `notif_stu_${now}_${i}`,
            recipient_type: 'student',
            recipient_id: students[i].student_id,
            title,
            message,
            is_read: false,
            notification_type: notificationType,
          });
        }
      }

      // Fetch sub-admins / faculty
      const { data: subAdmins } = await supabase
        .from('sub_admins')
        .select('email, role');

      if (subAdmins && subAdmins.length > 0) {
        for (let i = 0; i < subAdmins.length; i++) {
          rows.push({
            id: `notif_sub_${now}_${i}`,
            recipient_type: subAdmins[i].role || 'teacher',
            recipient_id: subAdmins[i].email,
            title,
            message,
            is_read: false,
            notification_type: notificationType,
          });
        }
      }

      // Insert in chunks of 150
      for (let i = 0; i < rows.length; i += 150) {
        await supabase.from('notifications').insert(rows.slice(i, i + 150));
      }

      window.dispatchEvent(new Event('notificationsUpdated'));
    } catch (error) {
      console.error('Failed to broadcast notification:', error);
    }
  }
};
