import { supabase } from '../lib/supabase';

export const notificationService = {
  async getForRecipient(recipientType: 'teacher' | 'student' | 'admin', recipientId: string): Promise<any[]> {
    const { data, error } = await supabase
      .from('notifications').select('*')
      .eq('recipient_type', recipientType)
      .or(`recipient_id.eq.${recipientId},recipient_id.eq.all`)
      .order('created_at', { ascending: false });
    if (error) throw error;
    const filtered = (data ?? []).filter(r => {
      if (recipientType !== 'admin') {
        return r.notification_type !== 'password_reset_request' && r.notification_type !== 'subadmin_password_reset_request';
      }
      return true;
    });
    return filtered.map(r => ({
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
    const validRecipientTypes = ['admin', 'student', 'teacher'];
    const sanitizedRecipientType = validRecipientTypes.includes(notif.recipientType)
      ? notif.recipientType
      : 'admin';

    const { error } = await supabase.from('notifications').insert({
      id: notif.id,
      recipient_type: sanitizedRecipientType,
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
  async getByRecipient(
    identifier: string,
    recipientType: 'student' | 'teacher' | 'admin' = 'student',
    accountCreatedAt?: string
  ): Promise<any[]> {
    if (!identifier) return [];

    let query = supabase
      .from('notifications')
      .select('*')
      .eq('recipient_type', recipientType)
      .or(`recipient_id.eq.${identifier},recipient_id.eq.all`);

    // For students: check account creation timestamp so old notifications from deleted students don't leak
    if (recipientType === 'student') {
      try {
        let stuCreatedAt = accountCreatedAt;
        if (!stuCreatedAt) {
          const { data: stu } = await supabase
            .from('students')
            .select('created_at')
            .eq('student_id', identifier)
            .maybeSingle();
          if (stu?.created_at) {
            stuCreatedAt = stu.created_at;
          }
        }

        if (stuCreatedAt) {
          // Allow small 5s clock buffer, but exclude anything older
          const bufferDate = new Date(new Date(stuCreatedAt).getTime() - 5000).toISOString();
          query = query.gte('created_at', bufferDate);

          // Clean up orphaned personal notifications addressed to this student_id created before this account existed
          Promise.resolve(
            supabase
              .from('notifications')
              .delete()
              .eq('recipient_id', identifier)
              .lt('created_at', bufferDate)
          ).catch(() => {});
        }
      } catch (e) {
        console.warn('[notificationService] Error checking student creation timestamp:', e);
      }
    }

    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) throw error;

    // Filter out password reset requests for students and teachers (only meant for Admin/Registrar)
    const filtered = (data ?? []).filter(r => {
      if (recipientType !== 'admin') {
        return r.notification_type !== 'password_reset_request' && r.notification_type !== 'subadmin_password_reset_request';
      }
      return true;
    });

    return filtered.map(r => ({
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
   * Fetch password reset requests submitted by students from the login page (intended for Registrar ONLY).
   */
  async getStudentPasswordResetRequests(): Promise<any[]> {
    try {
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('notification_type', 'password_reset_request')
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
    } catch (e) {
      console.warn('[notificationService] Failed to load student password reset requests:', e);
      return [];
    }
  },

  /**
   * Fetch password reset requests submitted by sub-admins from the login page (intended for Main Admin ONLY).
   */
  async getSubAdminPasswordResetRequests(): Promise<any[]> {
    try {
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('notification_type', 'subadmin_password_reset_request')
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
    } catch (e) {
      console.warn('[notificationService] Failed to load sub-admin password reset requests:', e);
      return [];
    }
  },

  /**
   * Generic fetcher - backward compatibility wrapper.
   */
  async getPasswordResetRequests(forRole?: 'admin' | 'registrar'): Promise<any[]> {
    if (forRole === 'admin') {
      return this.getSubAdminPasswordResetRequests();
    }
    if (forRole === 'registrar') {
      return this.getStudentPasswordResetRequests();
    }
    // If no role specified, return student reset requests by default
    return this.getStudentPasswordResetRequests();
  },

  /**
   * Mark all password reset request notifications for a given student or sub-admin as read / resolved.
   */
  async markPasswordResetRequestsAsRead(targetId: string): Promise<void> {
    try {
      await supabase
        .from('notifications')
        .update({ is_read: true })
        .in('notification_type', ['password_reset_request', 'subadmin_password_reset_request'])
        .eq('related_id', targetId);
    } catch (e) {
      console.warn('[notificationService] Failed to mark password reset request as read:', e);
    }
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
            recipient_type: subAdmins[i].role === 'teacher' ? 'teacher' : 'admin',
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
  },

  /**
   * Get Admin Notification Preferences from Supabase (shared across all devices)
   */
  async getAdminPreferences(): Promise<{ system: boolean; email: boolean }> {
    try {
      const { data, error } = await supabase
        .from('notifications')
        .select('message')
        .eq('id', 'admin_notification_preferences')
        .maybeSingle();

      if (!error && data?.message) {
        const parsed = JSON.parse(data.message);
        const system = parsed.system !== false;
        const email = parsed.email !== false;
        localStorage.setItem('admin_notif_system', String(system));
        localStorage.setItem('admin_notif_email', String(email));
        return { system, email };
      }
    } catch (e) {
      console.warn('[notificationService] Error reading admin preferences from DB:', e);
    }

    // Fallback to localStorage or default to true
    return {
      system: localStorage.getItem('admin_notif_system') !== 'false',
      email: localStorage.getItem('admin_notif_email') !== 'false',
    };
  },

  /**
   * Save Admin Notification Preferences to Supabase (broadcasted to all devices)
   */
  async setAdminPreferences(prefs: { system: boolean; email: boolean }): Promise<void> {
    localStorage.setItem('admin_notif_system', String(prefs.system));
    localStorage.setItem('admin_notif_email', String(prefs.email));

    try {
      await supabase.from('notifications').upsert({
        id: 'admin_notification_preferences',
        recipient_type: 'admin',
        recipient_id: 'admin_settings',
        title: 'admin_notif_prefs',
        message: JSON.stringify(prefs),
        is_read: true,
        notification_type: 'announcement',
      });
    } catch (e) {
      console.error('[notificationService] Failed to save admin preferences to DB:', e);
    }
  },

  /**
   * Fix legacy password reset requests that were historically saved with recipient_id = 'all'
   * so they are reassigned to their proper administrative roles ('registrar' / 'admin').
   */
  async cleanupOrphanedNotifications(): Promise<void> {
    try {
      await supabase
        .from('notifications')
        .update({ recipient_id: 'registrar' })
        .eq('notification_type', 'password_reset_request')
        .eq('recipient_id', 'all');

      await supabase
        .from('notifications')
        .update({ recipient_id: 'admin' })
        .eq('notification_type', 'subadmin_password_reset_request')
        .eq('recipient_id', 'all');
    } catch (e) {
      console.warn('[notificationService] cleanupOrphanedNotifications error:', e);
    }
  }
};
