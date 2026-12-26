import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, FileCheck2, IndianRupee } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { api } from '../services/api';
import { CsrNotification } from '../types';

/** How often to look for new payments from the gate. */
const POLL_MS = 60_000;

const rupees = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

interface Props {
  /** Open the receipt form filled in from this payment; without it there is no "Make receipt" button. */
  onMakeReceipt?: (notification: CsrNotification) => void;
}

/** Bell in the top bar: payments received at the gate (sent by the Gate Register tool). */
export const NotificationBell: React.FC<Props> = ({ onMakeReceipt }) => {
  const { tr } = useLanguage();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<CsrNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState('');
  const panel = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const result = await api.getNotifications();
      setItems(result.items);
      setUnread(result.unread);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  // Check now, then every minute while the tab is visible.
  useEffect(() => {
    load();
    const timer = setInterval(() => document.visibilityState === 'visible' && load(), POLL_MS);
    return () => clearInterval(timer);
  }, [load]);

  // Close when clicking outside.
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => panel.current && !panel.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  const markRead = async (n: CsrNotification) => {
    if (n.isRead) return;
    setItems((list) => list.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)));
    setUnread((c) => Math.max(0, c - 1));
    try {
      await api.markNotificationRead(n.id);
    } catch {
      load(); // put the real state back
    }
  };

  const markAll = async () => {
    setItems((list) => list.map((x) => ({ ...x, isRead: true })));
    setUnread(0);
    try {
      await api.markAllNotificationsRead();
    } catch {
      load();
    }
  };

  const label = unread
    ? tr(`${unread} new payments from the gate`, `गेटवरून ${unread} नवीन रक्कम`)
    : tr('Notifications', 'सूचना');

  return (
    <div className="relative" ref={panel}>
      <button
        onClick={() => {
          setOpen((v) => !v);
          if (!open) load();
        }}
        title={label}
        aria-label={label}
        aria-expanded={open}
        className="relative p-2 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 text-slate-700"
      >
        <Bell className="w-4 h-4" />
        {unread > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed sm:absolute left-2 right-2 sm:left-auto sm:right-0 top-[64px] sm:top-auto sm:mt-2 sm:w-96 bg-white border border-slate-200 shadow-xl z-50 text-xs">
          <div className="flex items-center justify-between px-3 py-2.5 border-b border-slate-100">
            <span className="font-bold text-slate-900">{tr('Payments received at the gate', 'गेटवर मिळालेली रक्कम')}</span>
            {unread > 0 && (
              <button onClick={markAll} className="flex items-center gap-1 font-semibold text-[#039583] hover:underline">
                <CheckCheck className="w-3.5 h-3.5" />
                {tr('Mark all read', 'सर्व वाचले')}
              </button>
            )}
          </div>

          <div className="max-h-[60vh] overflow-y-auto divide-y divide-slate-100">
            {error && <p className="p-3 text-rose-700">{error}</p>}
            {!error && items.length === 0 && (
              <p className="p-4 text-slate-500 text-center">{tr('No payments from the gate yet.', 'अजून गेटवरून रक्कम आलेली नाही.')}</p>
            )}
            {items.map((n) => (
              <div key={n.id} className={`p-3 ${n.isRead ? '' : 'bg-[#039583]/5'}`} onClick={() => markRead(n)}>
                <div className="flex items-start gap-2.5">
                  <div className={`p-1.5 shrink-0 ${n.isRead ? 'bg-slate-100 text-slate-500' : 'bg-[#039583] text-white'}`}>
                    <IndianRupee className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-extrabold text-slate-900 font-mono">{n.amount != null ? rupees(n.amount) : n.title}</span>
                      <span className="text-[10px] text-slate-400 shrink-0">{n.date}</span>
                    </div>
                    <div className="text-slate-700">
                      {tr('from', 'कडून')} <b>{n.visitorName}</b>
                      {n.mobileNo && <span className="text-slate-500"> · {n.mobileNo}</span>}
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono">{n.registrationId}</div>
                    {n.note && <div className="text-slate-500 mt-0.5">{n.note}</div>}
                    {onMakeReceipt && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        markRead(n);
                        setOpen(false);
                        onMakeReceipt(n);
                      }}
                      className="mt-1.5 inline-flex items-center gap-1 px-2 py-1 bg-[#023b77] hover:bg-[#023b77]/90 text-white font-semibold"
                    >
                      <FileCheck2 className="w-3.5 h-3.5" />
                      {tr('Make receipt', 'पावती बनवा')}
                    </button>
                    )}
                  </div>
                  {!n.isRead && <span className="w-2 h-2 rounded-full bg-[#039583] shrink-0 mt-1" aria-label={tr('New', 'नवीन')} />}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
