// Share into a WhatsApp or iMessage group chat. Motion never posts by itself: these open the
// chat app with a prefilled message the person reviews and sends. Anything in the message is
// visible to everyone in that chat, so callers keep the text generic and put details behind
// a link that checks access.
import { useState } from 'react';
import { Icon } from './ui';

export const whatsappUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;
// iOS Messages: "sms:&body=" opens a new message with the body filled in.
export const messagesUrl = (text: string) => `sms:&body=${encodeURIComponent(text)}`;
export const checkInLink = (id: string) => `${window.location.origin}/c/${id}`;

export function ShareToChat({ text, label = 'Send to a group chat' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const more = async () => {
    try {
      if (navigator.share) { await navigator.share({ text }); return; }
      await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000);
    } catch { /* share sheet dismissed */ }
  };
  return (
    <div className="chat-share" role="group" aria-label={label}>
      <span className="field-label">{label}</span>
      <div className="chat-share-row">
        <a className="btn secondary" href={whatsappUrl(text)} target="_blank" rel="noopener noreferrer">WhatsApp</a>
        <a className="btn secondary" href={messagesUrl(text)}>Messages</a>
        <button type="button" className="btn secondary" onClick={more}><Icon name="share" /> {copied ? 'Copied' : 'More'}</button>
      </div>
    </div>
  );
}
