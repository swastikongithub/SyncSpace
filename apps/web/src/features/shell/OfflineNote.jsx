import { WifiOff } from 'lucide-react';
import { useAuth } from '../../app/auth.jsx';
import { useLocalData } from '../../app/local-data.jsx';
import { useOnline } from '../../lib/online.js';

/**
 * A calm, persistent note while offline, inside the header so that losing the connection never
 * moves the page someone is writing on. It counts documents, not edits: that number changes only
 * when a document starts or stops having unsent edits, so it is always current. The exact number
 * of edits belongs to the open document's own status, beside which the note shows only one word
 * (`brief`), as it does on a phone; the whole sentence is still read out.
 */
export function OfflineNote({ brief = false }) {
  const online = useOnline();
  const auth = useAuth();
  const { pendingDocs } = useLocalData();
  if (online && auth.status !== 'offline') return null;
  const waiting = pendingDocs.length;
  return (
    <p role="status" className="flex flex-none items-center gap-1.5 rounded-md bg-caution-wash px-2 py-1.5 text-sm text-ink sm:gap-2 sm:px-2.5 min-[90rem]:min-w-0 min-[90rem]:shrink">
      <WifiOff aria-hidden="true" size={16} className="flex-none text-caution" />
      <span className="min-w-0 leading-snug">
        <span aria-hidden="true" className={`whitespace-nowrap font-semibold ${brief ? '' : 'sm:hidden'}`}>
          {online ? 'Not connected' : 'Offline'}
        </span>
        <span className={`sr-only whitespace-nowrap font-semibold ${brief ? '' : 'sm:not-sr-only'}`}>{online ? 'The SyncSpace server can’t be reached.' : 'You’re offline.'}</span>{' '}
        <span className={`sr-only ${brief ? '' : 'min-[90rem]:not-sr-only'}`}>
          Documents saved on this device stay editable
          {waiting > 0 ? `; ${waiting} ${waiting === 1 ? 'document has' : 'documents have'} edits waiting to sync.` : ', and edits sync when you reconnect.'}
        </span>
      </span>
    </p>
  );
}
