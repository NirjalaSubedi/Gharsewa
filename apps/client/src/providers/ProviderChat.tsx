import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { MessageCircle, MoreHorizontal, Send, Trash2 } from 'lucide-react';
import {
  fetchBookingMessages,
  hideBookingConversation,
  resolveImageUrl,
  sendBookingMessage
} from './api.js';
import ProviderAvatar from './ProviderAvatar.js';
import type { ProviderBooking, ProviderMessage } from './types.js';

type ProviderChatProps = {
  token: string;
  providerId: number;
  bookings: ProviderBooking[];
};

export default function ProviderChat({ token, providerId, bookings }: ProviderChatProps) {
  const [hiddenConversationIds, setHiddenConversationIds] = useState<Array<number | string>>([]);
  const conversations = useMemo(() => {
    const grouped = new Map<number, ProviderBooking>();
    for (const booking of bookings) {
      if (
        ['accepted', 'in_progress', 'completed'].includes(booking.status) &&
        !booking.is_hidden &&
        !hiddenConversationIds.includes(booking.id) &&
        !booking.chat_expired &&
        !grouped.has(booking.customer_id)
      ) {
        grouped.set(booking.customer_id, booking);
      }
    }
    return [...grouped.values()];
  }, [bookings, hiddenConversationIds]);
  const requestedBookingId = new URLSearchParams(window.location.search).get('bookingId');
  const selectionInitialized = useRef(false);
  const [selectedId, setSelectedId] = useState<number | string | null>(null);
  const [messages, setMessages] = useState<ProviderMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<number | string | null>(null);
  const [deletingConversationId, setDeletingConversationId] = useState<number | string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!selectionInitialized.current) {
      if (conversations.length === 0) return;
      const requestedBooking = bookings.find(
        (booking) => String(booking.id) === requestedBookingId
      );
      const requestedConversation = requestedBooking
        ? conversations.find((booking) => booking.customer_id === requestedBooking.customer_id)
        : undefined;
      setSelectedId(requestedConversation?.id ?? conversations[0].id);
      selectionInitialized.current = true;
      return;
    }
    if (!conversations.some((booking) => booking.id === selectedId)) {
      setSelectedId(conversations[0]?.id ?? null);
    }
  }, [bookings, conversations, requestedBookingId, selectedId]);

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

  async function handleHideConversation(id: number | string) {
    setDeletingConversationId(id);
    setError('');
    try {
      await hideBookingConversation(token, id);
      const customerId = bookings.find((booking) => booking.id === id)?.customer_id;
      setHiddenConversationIds((current) => [
        ...new Set([
          ...current,
          ...bookings
            .filter((booking) => booking.customer_id === customerId)
            .map((booking) => booking.id)
        ])
      ]);
      setOpenMenuId(null);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to remove this chat.');
    } finally {
      setDeletingConversationId(null);
    }
  }

  const selectedBooking = conversations.find((booking) => booking.id === selectedId);

  return (
    <section id="provider-messages" className="scroll-mt-24">
      {error && (
        <p role="alert" className="mb-4 rounded-xl border border-red-100 bg-red-50 px-5 py-3 text-sm text-red-700">
          {error}
        </p>
      )}
      {conversations.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center shadow-sm">
          <MessageCircle size={32} aria-hidden="true" className="mx-auto text-slate-300" />
          <p className="mt-3 text-sm text-slate-600">Chats are available after you accept a task.</p>
        </div>
      ) : (
        <div className="grid gap-4 md:min-h-[500px] md:grid-cols-[minmax(240px,0.8fr)_2fr]">
          <nav
            aria-label="Customer conversations"
            className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm"
          >
            <div className="flex items-center justify-between px-3 py-2">
              <h2 className="text-sm font-bold text-slate-900">Conversations</h2>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                {conversations.length}
              </span>
            </div>
            {conversations.map((booking) => (
              <div
                key={booking.id}
                className={`group relative mb-1 rounded-xl transition ${
                  selectedId === booking.id ? 'bg-orange-50' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-3 py-3 pl-3 pr-10">
                  <ProviderAvatar
                    name={booking.customer_name}
                    photoUrl={resolveImageUrl(booking.customer_profile_pic)}
                    className="h-10 w-10 shrink-0 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setSelectedId(booking.id)}
                    className={`min-w-0 flex-1 text-left ${
                      selectedId === booking.id ? 'text-orange-600' : 'text-slate-700'
                    }`}
                  >
                    <span className="block truncate text-sm font-semibold">
                      {booking.customer_name}
                    </span>
                    <span className="block truncate text-xs text-slate-500">
                      {booking.customer_location || 'Location not listed'}
                    </span>
                  </button>
                </div>
                <div className="absolute right-1 top-1">
                  <button
                    type="button"
                    aria-label={`More options for chat with ${booking.customer_name}`}
                    aria-expanded={openMenuId === booking.id}
                    onClick={() =>
                      setOpenMenuId((current) => (current === booking.id ? null : booking.id))
                    }
                    className="rounded-lg p-2 text-slate-500 hover:bg-white hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
                  >
                    <MoreHorizontal size={18} aria-hidden="true" />
                  </button>
                  {openMenuId === booking.id && (
                    <div
                      role="menu"
                      className="absolute right-0 top-full z-30 mt-1 min-w-36 rounded-lg border border-slate-200 bg-white p-1 shadow-lg"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        disabled={deletingConversationId === booking.id}
                        onClick={() => void handleHideConversation(booking.id)}
                        className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                      >
                        <Trash2 size={15} aria-hidden="true" />
                        {deletingConversationId === booking.id ? 'Removing...' : 'Delete chat'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </nav>
          <div className="flex min-h-[500px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3">
              {selectedBooking && (
                <ProviderAvatar
                  name={selectedBooking.customer_name}
                  photoUrl={resolveImageUrl(selectedBooking.customer_profile_pic)}
                  className="h-10 w-10 shrink-0 text-xs"
                />
              )}
              <div className="min-w-0">
                <p className="truncate font-semibold text-slate-900">
                  {selectedBooking?.customer_name}
                </p>
                <p className="truncate text-xs text-slate-500">
                  {selectedBooking?.customer_location || 'Location not listed'}
                </p>
              </div>
            </div>
            <div aria-live="polite" className="flex-1 space-y-3 overflow-y-auto p-4">
              {loading && messages.length === 0 && (
                <p role="status" className="text-sm text-slate-500">
                  Loading messages...
                </p>
              )}
              {!loading && messages.length === 0 && (
                <p className="text-sm text-slate-500">
                  Start the conversation to confirm task details.
                </p>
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
                  <time
                    className="mt-1 block text-[10px] opacity-70"
                    dateTime={message.created_at}
                  >
                    {new Date(message.created_at).toLocaleTimeString()}
                  </time>
                </div>
              ))}
            </div>
            <form onSubmit={handleSend} className="flex gap-2 border-t border-slate-100 p-3">
              <label className="sr-only" htmlFor="provider-message">
                Message customer
              </label>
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
