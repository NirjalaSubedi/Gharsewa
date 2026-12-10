import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { MessageCircle, MoreHorizontal, Send, Trash2 } from 'lucide-react';
import type { ProviderMessage } from '../../providers/types.js';
import ProviderAvatar from '../../providers/ProviderAvatar.js';
import { resolveImageUrl } from '../../providers/api.js';
import {
  fetchTakerBookingMessages,
  fetchTakerBookings,
  fetchTakerProfile,
  hideBookingConversation,
  sendTakerBookingMessage,
  TakerApiError,
  type TakerConversation
} from '../api.js';

export default function TakerMessagesPage() {
  const [bookingFilterId] = useState(
    () => new URLSearchParams(window.location.search).get('bookingId')
  );
  const [providerFilterId] = useState(() => {
    const rawProviderId = new URLSearchParams(window.location.search).get('providerId');
    const parsedProviderId = Number(rawProviderId);
    return rawProviderId && Number.isSafeInteger(parsedProviderId) && parsedProviderId > 0
      ? parsedProviderId
      : null;
  });
  const [token, setToken] = useState('');
  const [takerId, setTakerId] = useState<number | null>(null);
  const [conversations, setConversations] = useState<TakerConversation[]>([]);
  const [selectedId, setSelectedId] = useState<number | string | null>(null);
  const [messages, setMessages] = useState<ProviderMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<number | string | null>(null);
  const [deletingConversationId, setDeletingConversationId] = useState<number | string | null>(null);
  const [error, setError] = useState('');
  const visibleConversations = useMemo(
    () => {
      const requestedBooking =
        bookingFilterId === null
          ? undefined
          : conversations.find((conversation) => String(conversation.id) === bookingFilterId);
      if (bookingFilterId !== null && !requestedBooking) return [];

      const targetProviderId = requestedBooking?.provider_id ?? providerFilterId;
      const messageableConversations = conversations.filter(
        (conversation) =>
          conversation.status !== 'pending' &&
          conversation.status !== 'declined' &&
          !conversation.chat_expired &&
          !conversation.is_hidden
      );
      const scopedConversations =
        targetProviderId === null
          ? messageableConversations
          : messageableConversations.filter(
              (conversation) => conversation.provider_id === targetProviderId
            );
      const groupedConversations = new Map<number, TakerConversation>();
      for (const conversation of scopedConversations) {
        if (!groupedConversations.has(conversation.provider_id)) {
          groupedConversations.set(conversation.provider_id, conversation);
        }
      }
      return [...groupedConversations.values()];
    },
    [bookingFilterId, conversations, providerFilterId]
  );

  useEffect(() => {
    const accessToken = localStorage.getItem('gharsewaToken');
    if (!accessToken) {
      window.location.replace('/signin');
      return;
    }
    const validatedToken = accessToken;
    let active = true;

    async function loadInbox() {
      try {
        const [profile, bookings] = await Promise.all([
          fetchTakerProfile(validatedToken),
          fetchTakerBookings(validatedToken)
        ]);
        if (!active) return;
        if (profile.role !== 'taker') {
          window.location.replace(profile.role === 'provider' ? '/provider/dashboard' : '/admin');
          return;
        }
        setToken(validatedToken);
        setTakerId(profile.id);
        setConversations(bookings);
        const requestedBooking =
          bookingFilterId === null
            ? undefined
            : bookings.find((booking) => String(booking.id) === bookingFilterId);
        const targetProviderId = requestedBooking?.provider_id ?? providerFilterId;
        const selectableBookings = bookings.filter(
          (booking) =>
            booking.status !== 'pending' &&
            booking.status !== 'declined' &&
            !booking.chat_expired &&
            !booking.is_hidden
        );
        const selectedConversation =
          targetProviderId === null
            ? selectableBookings[0]
            : selectableBookings.find((booking) => booking.provider_id === targetProviderId);
        setSelectedId(selectedConversation?.id ?? null);
      } catch (failure) {
        if (!active) return;
        if (failure instanceof TakerApiError && failure.status === 401) {
          localStorage.removeItem('gharsewaToken');
          window.location.replace('/signin');
          return;
        }
        setError(failure instanceof Error ? failure.message : 'Unable to load conversations.');
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadInbox();
    return () => {
      active = false;
    };
  }, [bookingFilterId, providerFilterId]);

  useEffect(() => {
    if (!visibleConversations.some((conversation) => conversation.id === selectedId)) {
      setSelectedId(visibleConversations[0]?.id ?? null);
    }
  }, [visibleConversations, selectedId]);

  useEffect(() => {
    if (!token || !selectedId) {
      setMessages([]);
      return;
    }

    let active = true;
    let requestInFlight = false;
    async function loadMessages() {
      if (requestInFlight) return;
      requestInFlight = true;
      try {
        const nextMessages = await fetchTakerBookingMessages(token, selectedId!);
        if (active) {
          setMessages(nextMessages);
          setError('');
        }
      } catch (failure) {
        if (active) setError(failure instanceof Error ? failure.message : 'Unable to load messages.');
      } finally {
        requestInFlight = false;
        if (active) setMessagesLoading(false);
      }
    }

    setMessagesLoading(true);
    void loadMessages();
    const timer = window.setInterval(() => void loadMessages(), 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [token, selectedId]);

  async function handleSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || !selectedId || !draft.trim()) return;
    setSending(true);
    setError('');
    try {
      await sendTakerBookingMessage(token, selectedId, draft.trim());
      setDraft('');
      setMessages(await fetchTakerBookingMessages(token, selectedId));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  }

  async function handleHideConversation(bookingId: number | string) {
    if (!token) return;
    setDeletingConversationId(bookingId);
    setError('');
    try {
      await hideBookingConversation(token, bookingId);
      const hiddenProviderId = conversations.find(
        (conversation) => conversation.id === bookingId
      )?.provider_id;
      setConversations((current) =>
        current.map((conversation) =>
          conversation.id === bookingId || conversation.provider_id === hiddenProviderId
            ? { ...conversation, is_hidden: true }
            : conversation
        )
      );
      setOpenMenuId(null);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to remove this chat.');
    } finally {
      setDeletingConversationId(null);
    }
  }

  const selectedConversation = visibleConversations.find(
    (conversation) => conversation.id === selectedId
  );

  return (
    <main className="min-h-[calc(100vh-4.25rem)] bg-slate-50 px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-6xl">
        {error && (
          <p role="alert" className="mb-4 rounded-xl border border-red-100 bg-red-50 px-5 py-3 text-sm text-red-700">
            {error}
          </p>
        )}
        {loading ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <p role="status" className="text-sm text-slate-500">
              Loading conversations...
            </p>
          </section>
        ) : visibleConversations.length === 0 ? (
          <section className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center shadow-sm">
            <MessageCircle size={32} aria-hidden="true" className="mx-auto text-slate-300" />
            <div className="mt-3">
              <p className="font-semibold text-slate-800">
                {providerFilterId === null
                  ? 'No conversations yet'
                  : 'No active conversation with this provider'}
              </p>
              <p className="mt-2 text-sm text-slate-500">
                {providerFilterId === null
                  ? 'Messages become available after a provider accepts your request.'
                  : 'Chat is available after you book and the provider accepts the request.'}
              </p>
            </div>
          </section>
        ) : (
          <div className="grid gap-4 md:min-h-[500px] md:grid-cols-[minmax(240px,0.8fr)_2fr]">
            <nav
              aria-label="Conversations"
              className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm"
            >
              <div className="flex items-center justify-between px-3 py-2">
                <h2 className="text-sm font-bold text-slate-900">Conversations</h2>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                  {visibleConversations.length}
                </span>
              </div>
                {visibleConversations.map((conversation) => (
                  <div
                    key={conversation.id}
                    className={`group relative mb-1 rounded-xl transition ${
                      selectedId === conversation.id ? 'bg-orange-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-3 py-3 pl-3 pr-10">
                      <a
                        href={`/providers/${conversation.provider_id}`}
                        aria-label={`View ${conversation.provider_name}'s profile`}
                        title={`View ${conversation.provider_name}'s profile`}
                        className="shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
                      >
                        <ProviderAvatar
                          name={conversation.provider_name}
                          photoUrl={resolveImageUrl(conversation.provider_profile_pic)}
                          className="h-10 w-10 shrink-0 text-xs"
                        />
                      </a>
                      <button
                        type="button"
                        onClick={() => setSelectedId(conversation.id)}
                        className={`min-w-0 flex-1 text-left ${
                          selectedId === conversation.id ? 'text-orange-600' : 'text-slate-700'
                        }`}
                      >
                        <span className="block truncate text-sm font-semibold">
                          {conversation.provider_name}
                        </span>
                        <span className="block truncate text-xs text-slate-500">
                          {conversation.title}
                        </span>
                      </button>
                    </div>
                    <div className="absolute right-1 top-1">
                      <button
                        type="button"
                        aria-label={`More options for chat with ${conversation.provider_name}`}
                        aria-expanded={openMenuId === conversation.id}
                        onClick={() =>
                          setOpenMenuId((current) =>
                            current === conversation.id ? null : conversation.id
                          )
                        }
                        className="rounded-lg p-2 text-slate-500 opacity-100 hover:bg-white hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
                      >
                        <MoreHorizontal size={18} aria-hidden="true" />
                      </button>
                      {openMenuId === conversation.id && (
                        <div
                          role="menu"
                          className="absolute right-0 top-full z-30 mt-1 min-w-36 rounded-lg border border-slate-200 bg-white p-1 shadow-lg"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            disabled={deletingConversationId === conversation.id}
                            onClick={() => void handleHideConversation(conversation.id)}
                            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                          >
                            <Trash2 size={15} aria-hidden="true" />
                            {deletingConversationId === conversation.id ? 'Removing...' : 'Delete chat'}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
            </nav>
            <section className="flex min-h-[500px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3">
                  {selectedConversation && (
                    <a
                      href={`/providers/${selectedConversation.provider_id}`}
                      aria-label={`View ${selectedConversation.provider_name}'s profile`}
                      title={`View ${selectedConversation.provider_name}'s profile`}
                      className="shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
                    >
                      <ProviderAvatar
                        name={selectedConversation.provider_name}
                        photoUrl={resolveImageUrl(selectedConversation.provider_profile_pic)}
                        className="h-10 w-10 text-xs"
                      />
                    </a>
                  )}
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">
                      {selectedConversation?.provider_name}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {selectedConversation?.title}
                      {selectedConversation?.provider_location
                        ? ` · ${selectedConversation.provider_location}`
                        : ''}
                    </p>
                  </div>
                </div>
                <div
                  aria-live="polite"
                  className="flex-1 space-y-3 overflow-y-auto p-4"
                >
                  {messagesLoading && messages.length === 0 && (
                    <p role="status" className="text-sm text-slate-500">
                      Loading messages...
                    </p>
                  )}
                  {!messagesLoading && messages.length === 0 && (
                    <p className="text-sm text-slate-500">
                      Start the conversation to confirm task details.
                    </p>
                  )}
                  {messages.map((message) => (
                    <div
                      key={message.id}
                      className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${
                        message.sender_id === takerId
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
                  <label className="sr-only" htmlFor="taker-message">
                    Message provider
                  </label>
                  <input
                    id="taker-message"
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
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
