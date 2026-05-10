import { supabase } from '../lib/supabase';

export const notificationService = {
  async getForRecipient(recipientType: 'teacher' | 'student' | 'admin', recipientId: string): Promise<any[]> {
    const { data, error } = await supabase
      .from('notifications').select('*')
      .eq('recipient_type', recipientType).eq('recipient_id', recipientId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []).map(r => ({
      id: r.id, recipientType: r.recipient_type, recipientId: r.recipient_id,
      title: r.title, message: r.message, isRead: r.is_read,
      notificationType: r.notification_type, relatedId: r.related_id, createdAt: r.created_at,
    }));
  },

  async create(notif: any): Promise<void> {
    const { error } = await supabase.from('notifications').insert({
      id: notif.id, recipient_type: notif.recipientType, recipient_id: notif.recipientId,
      title: notif.title, message: notif.message, is_read: notif.isRead ?? false,
      notification_type: notif.notificationType ?? null, related_id: notif.relatedId ?? null,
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

  // Lookup by recipientId = email (for teachers)
  async getByRecipient(email: string): Promise<any[]> {
    const { data, error } = await supabase
      .from('notifications').select('*')
      .eq('recipient_id', email)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []).map(r => ({
      id: r.id, recipientType: r.recipient_type, recipientId: r.recipient_id,
      title: r.title, message: r.message, read: r.is_read,
      from: r.notification_type, createdAt: r.created_at,
    }));
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from('notifications').delete().eq('id', id);
    if (error) throw error;
  },
};
