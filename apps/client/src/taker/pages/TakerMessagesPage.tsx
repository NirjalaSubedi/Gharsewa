import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowLeft, MessageCircle, Send } from 'lucide-react';
import type { ProviderMessage } from '../../providers/types.js';
import ProviderAvatar from '../../providers/ProviderAvatar.js';
import { resolveImageUrl } from '../../providers/api.js';
import {
  fetchTakerBookingMessages,
  fetchTakerBookings,
  fetchTakerProfile,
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
  const [error, setError] = useState('');
  const visibleConversations = useMemo(
    () => {
      const messageableConversations = conversations.filter(
        (conversation) => conversation.status !== 'pending' && conversation.status !== 'declined'
      );
      if (bookingFilterId !== null) {
        return messageableConversations.filter(
          (conversation) => String(conversation.id) === bookingFilterId
        );
      }
      return providerFilterId === null
        ? messageableConversations
        : messageableConversations.filter(
            (conversation) => conversation.provider_id === providerFilterId
          );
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
        const selectedConversation =
          bookingFilterId !== null
            ? bookings.find(
                (booking) =>
                  String(booking.id) === bookingFilterId &&
                  booking.status !== 'pending' &&
                  booking.status !== 'declined'
              )
            : providerFilterId === null
            ? bookings[0]
            : bookings.find((booking) => booking.provider_id === providerFilterId);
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

  const selectedConversation = visibleConversations.find(
    (conversation) => conversation.id === selectedId
  );

  return (
    <main className="min-h-[calc(100vh-4.25rem)] bg-slate-50 px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <a
          href="/"
          className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-orange-600"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Back to home
        </a>
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
            <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900">
              <MessageCircle size={21} aria-hidden="true" className="text-orange-600" />
              Messages
            </h1>
          </div>
          {error && (
            <p role="alert" className="border-b border-red-100 bg-red-50 px-5 py-3 text-sm text-red-700">
              {error}
            </p>
          )}
          {loading ? (
            <p role="status" className="p-8 text-center text-sm text-slate-500">
              Loading conversations...
            </p>
          ) : visibleConversations.length === 0 ? (
            <div className="p-8 text-center">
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
          ) : (
            <div className="grid min-h-[440px] md:grid-cols-[minmax(210px,0.8fr)_2fr]">
              <nav
                aria-label="Conversations"
                className="border-b border-slate-100 p-2 md:border-b-0 md:border-r"
              >
                {visibleConversations.map((conversation) => (
                  <button
                    key={conversation.id}
                    type="button"
                    onClick={() => setSelectedId(conversation.id)}
                    className={`mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition ${
                      selectedId === conversation.id
                        ? 'bg-orange-50 text-orange-600'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <ProviderAvatar
                      name={conversation.provider_name}
                      photoUrl={resolveImageUrl(conversation.provider_profile_pic)}
                      className="h-10 w-10 shrink-0 text-xs"
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">
                        {conversation.provider_name}
                      </span>
                      <span className="block truncate text-xs text-slate-500">
                        {conversation.title}
                      </span>
                    </span>
                  </button>
                ))}
              </nav>
              <div className="flex min-h-[440px] flex-col">
                <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3">
                  {selectedConversation && (
                    <ProviderAvatar
                      name={selectedConversation.provider_name}
                      photoUrl={resolveImageUrl(selectedConversation.provider_profile_pic)}
                      className="h-10 w-10 shrink-0 text-xs"
                    />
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
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
