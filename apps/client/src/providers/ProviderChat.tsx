import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { MessageCircle, Send } from 'lucide-react';
import { fetchBookingMessages, sendBookingMessage } from './api.js';
import type { ProviderBooking, ProviderMessage } from './types.js';

type ProviderChatProps = {
  token: string;
  providerId: number;
  bookings: ProviderBooking[];
};

export default function ProviderChat({ token, providerId, bookings }: ProviderChatProps) {
  const conversations = useMemo(
    () => bookings.filter((booking) => ['accepted', 'in_progress', 'completed'].includes(booking.status)),
    [bookings]
  );
  const [selectedId, setSelectedId] = useState<number | string | null>(conversations[0]?.id ?? null);
  const [messages, setMessages] = useState<ProviderMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!conversations.some((booking) => booking.id === selectedId)) {
      setSelectedId(conversations[0]?.id ?? null);
    }
  }, [conversations, selectedId]);

  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      return;
    }

    let active = true;
    let requestInFlight = false;
    async function loadMessages() {
      if (requestInFlight) return;
      requestInFlight = true;
      try {
        const nextMessages = await fetchBookingMessages(token, selectedId!);
        if (active) {
          setMessages(nextMessages);
          setError('');
        }
      } catch (failure) {
        if (active) setError(failure instanceof Error ? failure.message : 'Unable to load messages.');
      } finally {
        requestInFlight = false;
        if (active) setLoading(false);
      }
    }

    setLoading(true);
    void loadMessages();
    const timer = window.setInterval(() => void loadMessages(), 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [token, selectedId]);

  async function handleSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedId || !draft.trim()) return;
    setSending(true);
    setError('');
    try {
      await sendBookingMessage(token, selectedId, draft.trim());
      setDraft('');
      setMessages(await fetchBookingMessages(token, selectedId));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  }

  const selectedBooking = conversations.find((booking) => booking.id === selectedId);

  return (
    <section id="provider-messages" className="card scroll-mt-24 overflow-hidden">
      <div className="border-b border-slate-100 px-5 py-4">
        <h2 className="flex items-center gap-2 text-xl font-bold text-slate-900">
          <MessageCircle size={20} aria-hidden="true" /> Customer messages
        </h2>
      </div>
      {conversations.length === 0 ? (
        <p className="p-6 text-sm text-slate-500">Chats are available after you accept a task.</p>
      ) : (
        <div className="grid min-h-[360px] md:grid-cols-[minmax(150px,0.8fr)_2fr]">
          <nav aria-label="Customer conversations" className="border-b border-slate-100 p-2 md:border-b-0 md:border-r">
            {conversations.map((booking) => (
              <button
                key={booking.id}
                type="button"
                onClick={() => setSelectedId(booking.id)}
                className={`mb-1 w-full rounded-xl px-3 py-2 text-left text-sm ${
                  selectedId === booking.id ? 'bg-orange-50 text-orange-600' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="block truncate font-semibold">{booking.customer_name}</span>
                <span className="block truncate text-xs">{booking.title}</span>
              </button>
            ))}
          </nav>
          <div className="flex min-h-[360px] flex-col">
            <div className="border-b border-slate-100 px-4 py-3">
              <p className="font-semibold text-slate-900">{selectedBooking?.customer_name}</p>
              <p className="text-xs text-slate-500">{selectedBooking?.title} · {selectedBooking?.location}</p>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {loading && messages.length === 0 && (
                <p role="status" className="text-sm text-slate-500">Loading messages...</p>
              )}
              {!loading && messages.length === 0 && (
                <p className="text-sm text-slate-500">Start the conversation to confirm task details.</p>
              )}
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${
                    message.sender_id === providerId
                      ? 'ml-auto bg-orange-200 text-orange-950'
                      : 'bg-slate-100 text-slate-800'
                  }`}
                >
                  <p>{message.body}</p>
                  <time className="mt-1 block text-[10px] opacity-70" dateTime={message.created_at}>
                    {new Date(message.created_at).toLocaleTimeString()}
                  </time>
                </div>
              ))}
            </div>
            {error && <p role="alert" className="px-4 pb-2 text-sm text-red-600">{error}</p>}
            <form onSubmit={handleSend} className="flex gap-2 border-t border-slate-100 p-3">
              <label className="sr-only" htmlFor="provider-message">Message customer</label>
              <input
                id="provider-message"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                maxLength={2000}
                placeholder="Write a message..."
                className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-orange-600"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                aria-label="Send message"
                className="rounded-xl bg-orange-600 px-3 text-white hover:bg-orange-700 disabled:opacity-50"
              >
                <Send size={17} aria-hidden="true" />
              </button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
