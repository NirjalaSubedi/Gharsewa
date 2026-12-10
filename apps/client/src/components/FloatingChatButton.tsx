import { createPortal } from 'react-dom';
import { MessageCircle } from 'lucide-react';

export default function FloatingChatButton({ href }: { href: string }) {
  return createPortal(
    <a
      href={href}
      aria-label="Open chat"
      title="Chat"
      className="fixed bottom-5 right-5 z-[60] inline-flex items-center gap-2 rounded-full bg-orange-600 px-5 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-orange-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
    >
      <MessageCircle size={19} aria-hidden="true" />
      Chat
    </a>,
    document.body
  );
}
