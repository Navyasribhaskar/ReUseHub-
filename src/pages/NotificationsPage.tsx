import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import type { AppNotification, AppView } from '../../shared/types.ts';
import { apiRequest, formatDateTime } from '../lib/api.ts';
import { useRealtimeEvents } from '../lib/realtime.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { Button, Card, EmptyState, SegmentedTabs } from '../components/ui/Primitives.tsx';

export function NotificationsPage({
  onNavigate,
  onToast,
}: {
  onNavigate: (view: AppView) => void;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const { user, setUnreadNotifications } = useAuth();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await apiRequest<{ notifications: AppNotification[]; unreadCount: number }>(
        '/api/notifications',
      );
      setItems(res.notifications);
      setUnreadNotifications(res.unreadCount);
    } finally {
      setLoading(false);
    }
  }, [user, setUnreadNotifications]);

  useEffect(() => {
    load();
  }, [load]);

  useRealtimeEvents(['notifications'], () => {
    if (user) load();
  });

  if (!user) {
    return (
      <div className="max-w-[640px] mx-auto px-5 py-16 text-center space-y-4">
        <p className="text-sm text-[#4D5E65]">Sign in to view your notifications.</p>
        <Button onClick={() => onNavigate('auth')}>Sign In</Button>
      </div>
    );
  }

  async function markRead(id: string) {
    try {
      await apiRequest(`/api/notifications/${id}/read`, { method: 'POST' });
      await load();
    } catch (err: any) {
      onToast(err.message || 'Could not update notification.', 'error');
    }
  }

  async function markAllRead() {
    try {
      await apiRequest('/api/notifications/read-all', { method: 'POST' });
      onToast('All notifications marked read.', 'success');
      await load();
    } catch (err: any) {
      onToast(err.message || 'Could not mark notifications read.', 'error');
    }
  }

  const shown = filter === 'unread' ? items.filter((n) => !n.readAt) : items;
  const unreadCount = items.filter((n) => !n.readAt).length;

  return (
    <div className="max-w-[860px] mx-auto px-5 py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#CFDDE0] pb-6">
        <div>
          <p className="text-xs font-medium text-[#2E6A56] mb-1">Notification Center</p>
          <h1 className="font-display text-3xl font-semibold text-[#1F2D33]">Updates & Activity</h1>
        </div>
        {unreadCount > 0 && (
          <Button variant="outline" size="sm" onClick={markAllRead}>
            <CheckCheck className="w-4 h-4" />
            Mark all as read
          </Button>
        )}
      </div>

      <SegmentedTabs
        value={filter}
        onChange={setFilter}
        tabs={[
          { id: 'all', label: 'All', count: items.length },
          { id: 'unread', label: 'Unread', count: unreadCount },
        ]}
      />

      {loading ? (
        <p className="text-sm text-[#4D5E65]">Loading notifications...</p>
      ) : shown.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={filter === 'unread' ? 'You are all caught up' : 'No notifications yet'}
          description="Notifications are generated only by real requests, reservations, deliveries, and verification reviews."
        />
      ) : (
        <div className="space-y-3">
          {shown.map((n) => (
            <Card
              key={n.id}
              className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                !n.readAt ? 'bg-[#E6F3EE]/60 border-[#B7D6C9]' : ''
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs text-[#4D5E65]">
                  <span className="font-medium text-[#3D6E7E]">
                    {!n.readAt ? 'Unread' : 'Read'}
                  </span>
                  <span>·</span>
                  <span className="font-mono">{formatDateTime(n.createdAt)}</span>
                </div>
                <h2 className="text-sm font-semibold text-[#1F2D33]">{n.title}</h2>
                <p className="text-sm text-[#4D5E65]">{n.message}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {n.linkView && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      if (!n.readAt) await markRead(n.id);
                      onNavigate(n.linkView as AppView);
                    }}
                  >
                    Open
                  </Button>
                )}
                {!n.readAt && (
                  <Button size="sm" variant="ghost" onClick={() => markRead(n.id)}>
                    Mark read
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
