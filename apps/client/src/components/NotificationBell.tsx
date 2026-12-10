import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';

type NotificationEvent = 'booking_request' | 'booking_status' | 'message';
type NotificationUserRole = 'taker' | 'provider';

type UserNotification = {
  id: string;
  booking_id: string | null;
  event_type: NotificationEvent;
  title: string;
  body: string;
  created_at: string;
  read_at: string | null;
};

type NotificationBellProps = {
  role: NotificationUserRole;
};

type NotificationResponse = {
  notifications: UserNotification[];
  unread_count: number;
};

const apiBaseUrl = (import.meta.env.VITE_API_URL ?? 'http://localhost:5000').replace(/\/$/, '');

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isNotification(value: unknown): value is UserNotification {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    (typeof value.booking_id === 'string' || value.booking_id === null) &&
    (value.event_type === 'booking_request' ||
      value.event_type === 'booking_status' ||
      value.event_type === 'message') &&
    typeof value.title === 'string' &&
    typeof value.body === 'string' &&
    typeof value.created_at === 'string' &&
    (typeof value.read_at === 'string' || value.read_at === null)
  );
}

function isNotificationResponse(value: unknown): value is NotificationResponse {
  return (
    isRecord(value) &&
    Array.isArray(value.notifications) &&
    value.notifications.every(isNotification) &&
    typeof value.unread_count === 'number'
  );
}

async function requestJson(
  token: string,
  path: string,
  method?: 'PATCH' | 'POST' | 'DELETE'
): Promise<unknown> {
  const response = await fetch(`${apiBaseUrl}/api/notifications${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(method ? { 'Content-Type': 'application/json' } : {})
    }
  });
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok) {
    throw new Error(
      isRecord(payload) && typeof payload.error === 'string'
        ? payload.error
        : `Unable to load notifications (HTTP ${response.status}).`
    );
  }
  return payload;
}

function getNotificationHref(
  notification: UserNotification,
  role: NotificationUserRole
): string {
  if (notification.event_type === 'booking_request') return '/provider/dashboard';
  if (notification.event_type === 'message') {
    const messagesPath = role === 'provider' ? '/provider/messages' : '/messages';
    return notification.booking_id
      ? `${messagesPath}?bookingId=${encodeURIComponent(notification.booking_id)}`
      : messagesPath;
  }
  return role === 'taker' ? '/taker/bookings' : '/provider/dashboard';
}

export default function NotificationBell({ role }: NotificationBellProps) {
  const [token] = useState(() => localStorage.getItem('gharsewaToken') ?? '');
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;

    async function loadNotifications() {
      try {
        const payload = await requestJson(token, '');
        if (!isNotificationResponse(payload)) {
          throw new Error('The server returned an invalid notifications response.');
        }
        if (active) {
          setNotifications(payload.notifications);
          setUnreadCount(payload.unread_count);
          setError('');
        }
      } catch (failure) {
        if (active) {
          setError(
            failure instanceof Error ? failure.message : 'Unable to load notifications.'
          );
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }

    setIsLoading(true);
    void loadNotifications();
    const intervalId = window.setInterval(() => void loadNotifications(), 15000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [token]);

  useEffect(() => {
    if (!isOpen) return;

    function handleOutsideClick(event: MouseEvent) {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setIsOpen(false);
    }

    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  async function handleMarkAllRead() {
    setError('');
    try {
      await requestJson(token, '/read-all', 'POST');
      setNotifications((current) =>
        current.map((notification) => ({
          ...notification,
          read_at: notification.read_at ?? new Date().toISOString()
        }))
      );
      setUnreadCount(0);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to mark notifications read.');
    }
  }

  async function handleClearAll() {
    setError('');
    try {
      await requestJson(token, '/clear-all', 'DELETE');
      setNotifications([]);
      setUnreadCount(0);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to clear notifications.');
    }
  }

  async function handleNotificationClick(notification: UserNotification) {
    if (notification.read_at === null) {
      setError('');
      try {
        await requestJson(token, `/${encodeURIComponent(notification.id)}/read`, 'PATCH');
        setNotifications((current) =>
          current.map((item) =>
            item.id === notification.id ? { ...item, read_at: new Date().toISOString() } : item
          )
        );
        setUnreadCount((count) => Math.max(0, count - 1));
      } catch (failure) {
        setError(failure instanceof Error ? failure.message : 'Unable to update notification.');
        return;
      }
    }
    window.location.assign(getNotificationHref(notification, role));
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
        aria-expanded={isOpen}
        aria-controls="notification-menu"
        onClick={() => setIsOpen((open) => !open)}
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-full text-orange-600 transition hover:bg-orange-50 hover:text-orange-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
      >
        <Bell size={20} aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-orange-600 px-1 text-center text-[10px] font-bold leading-4 text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <section
          id="notification-menu"
          aria-label="Notifications"
          className="absolute right-0 top-full z-[70] mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-slate-200 bg-white text-left shadow-xl sm:w-96"
        >
          <header className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <h2 className="font-bold text-slate-900">Notifications</h2>
            <div className="flex items-center gap-3">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => void handleMarkAllRead()}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-orange-700 hover:text-orange-900"
                >
                  <CheckCheck size={15} aria-hidden="true" />
                  Mark all read
                </button>
              )}
              {notifications.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleClearAll()}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-800"
                >
                  <Trash2 size={14} aria-hidden="true" />
                  Clear all
                </button>
              )}
            </div>
          </header>
          {error && (
            <p role="alert" className="border-b border-red-100 bg-red-50 px-4 py-2 text-xs text-red-700">
              {error}
            </p>
          )}
          <div className="max-h-96 overflow-y-auto">
            {notifications.length === 0 && (
              <p className="px-4 py-8 text-center text-sm text-slate-500">
                {isLoading ? 'Loading notifications...' : 'You have no notifications yet.'}
              </p>
            )}
            {notifications.map((notification) => (
              <button
                key={notification.id}
                type="button"
                onClick={() => void handleNotificationClick(notification)}
                className={`block w-full border-b border-slate-100 px-4 py-3 text-left transition hover:bg-orange-50 ${
                  notification.read_at === null ? 'bg-orange-50/60' : 'bg-white'
                }`}
              >
                <span className="flex items-start gap-3">
                  <span
                    className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                      notification.read_at === null ? 'bg-orange-600' : 'bg-transparent'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-slate-900">
                      {notification.title}
                    </span>
                    <span className="mt-0.5 block break-words text-sm text-slate-600">
                      {notification.body}
                    </span>
                    <time
                      dateTime={notification.created_at}
                      className="mt-1 block text-xs text-slate-400"
                    >
                      {new Date(notification.created_at).toLocaleString()}
                    </time>
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
