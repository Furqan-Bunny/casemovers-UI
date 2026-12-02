import { useState, useEffect, useCallback } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, where, onSnapshot, doc, updateDoc, orderBy, limit } from 'firebase/firestore';

interface Notification {
  id: string;
  userId: string;
  userType: string;
  type: string;
  title: string;
  message: string;
  link?: string;
  read: boolean;
  createdAt: any;
  reportId?: string;
  reportDate?: string;
}

export const useNotifications = (userId: string | undefined, userType: string | undefined) => {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!userId || !userType) {
      console.log('❌ No userId or userType:', { userId, userType });
      setLoading(false);
      return;
    }

    console.log('🔔 Fetching notifications for:', { userId, userType });

    // Real-time listener for notifications (simplified query without orderBy to avoid index)
    const q = query(
      collection(db, 'notifications'),
      where('userId', '==', userId),
      where('userType', '==', userType),
      limit(50)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const notificationsList: Notification[] = [];
      snapshot.forEach((doc) => {
        notificationsList.push({
          id: doc.id,
          ...doc.data()
        } as Notification);
      });

      // Sort manually by createdAt (most recent first)
      notificationsList.sort((a, b) => {
        const aTime = a.createdAt?.toDate?.()?.getTime() || 0;
        const bTime = b.createdAt?.toDate?.()?.getTime() || 0;
        return bTime - aTime;
      });

      // Take only latest 20
      const latestNotifications = notificationsList.slice(0, 20);

      console.log('✅ Notifications fetched:', latestNotifications.length, latestNotifications);
      setNotifications(latestNotifications);
      setUnreadCount(latestNotifications.filter(n => !n.read).length);
      setLoading(false);
    }, (error) => {
      console.error('❌ Error fetching notifications:', error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [userId, userType]);

  const markAsRead = useCallback(async (notificationId: string) => {
    try {
      const notificationRef = doc(db, 'notifications', notificationId);
      await updateDoc(notificationRef, {
        read: true
      });
    } catch (error) {
      console.error('Error marking notification as read:', error);
    }
  }, []);

  const markAllAsRead = useCallback(async () => {
    try {
      const unreadNotifications = notifications.filter(n => !n.read);
      const updates = unreadNotifications.map(notification => {
        const notificationRef = doc(db, 'notifications', notification.id);
        return updateDoc(notificationRef, { read: true });
      });
      await Promise.all(updates);
    } catch (error) {
      console.error('Error marking all notifications as read:', error);
    }
  }, [notifications]);

  return {
    notifications,
    loading,
    unreadCount,
    markAsRead,
    markAllAsRead
  };
};
