import React, { useState } from 'react';
import { User } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { NotificationBell } from './NotificationBell';
import { api } from '../services/api';
import { 
  MessageSquare, 
  ShieldCheck,
  ChevronDown,
  LogOut,
  Plus,
  Globe,
  Check,
  Menu,
  KeyRound,
  X
} from 'lucide-react';

interface NavbarProps {
  user: User | null;
  onOpenQuickOutreach: () => void;
  onOpenAddPartner: () => void;
  onLogout: () => void;
  /** Mobile only: a menu button that opens the sidebar drawer. */
  onOpenMenu?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  user,
  onOpenQuickOutreach,
  onOpenAddPartner,
  onLogout,
  onOpenMenu,
}) => {
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const [showLangMenu, setShowLangMenu] = useState(false);
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const { language, setLanguage, t, tr, tv } = useLanguage();

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6 py-3.5 bg-white border-b border-slate-200 text-slate-900 shadow-xs">
      {/* Brand Logo & Wordmark "PHP Office" */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <div className="w-10 h-10 rounded-full bg-white border border-slate-200 p-0.5 shadow-xs overflow-hidden flex items-center justify-center shrink-0">
          <img 
            src="/logo.png" 
            alt={tr('Palawi Logo', 'पालवी लोगो')} 
            className="w-full h-full object-contain"
          />
        </div>
        <div className="flex flex-col min-w-0">
          <span className="text-lg sm:text-xl font-bold tracking-tight text-[#023b77] whitespace-nowrap leading-tight">
            {tr('PHP Office', 'पीएचपी ऑफिस')}
          </span>
          <span className="hidden sm:block text-[10px] text-[#039583] font-semibold leading-none">
            {tr('Pandharpur Center • A Touch of Life', 'पंढरपूर केंद्र • जीवनाचा स्पर्श')}
          </span>
        </div>
      </div>

      {/* Navigation Links, Language Switcher & Action Buttons */}
      <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
        {/* Language Selector Dropdown */}
        <div className="relative">
          <button
            onClick={() => {
              setShowLangMenu(!showLangMenu);
              setShowAccountMenu(false);
            }}
            className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 text-xs font-semibold text-slate-700 transition-colors"
            title={tr('Switch language', 'भाषा बदला')}
          >
            <Globe className="w-3.5 h-3.5 text-[#039583]" />
            <span className="hidden sm:inline">{language === 'mr' ? 'मराठी' : 'English'}</span>
            <span className="sm:hidden">{language === 'mr' ? 'MR' : 'EN'}</span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>

          {showLangMenu && (
            <div className="absolute right-0 mt-2 w-44 bg-white border border-slate-200 shadow-xl py-1 z-50 text-xs">
              <div className="px-3 py-1.5 border-b border-slate-100">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  {t('lang.select')}
                </p>
              </div>
              <button
                onClick={() => {
                  setLanguage('en');
                  setShowLangMenu(false);
                }}
                className={`w-full text-left px-3 py-2 flex items-center justify-between hover:bg-slate-50 transition-colors ${
                  language === 'en' ? 'font-bold text-[#039583] bg-slate-50' : 'text-slate-700'
                }`}
              >
                <span>English</span>
                {language === 'en' && <Check className="w-3.5 h-3.5 text-[#039583]" />}
              </button>
              <button
                onClick={() => {
                  setLanguage('mr');
                  setShowLangMenu(false);
                }}
                className={`w-full text-left px-3 py-2 flex items-center justify-between hover:bg-slate-50 transition-colors ${
                  language === 'mr' ? 'font-bold text-[#039583] bg-slate-50' : 'text-slate-700'
                }`}
              >
                <span>मराठी</span>
                {language === 'mr' && <Check className="w-3.5 h-3.5 text-[#039583]" />}
              </button>
            </div>
          )}
        </div>

        {user && (
          <>
            {/* Adding a CSR partner is admin work */}
            {user.role === 'Admin' && (
              <>
                <button
                  onClick={onOpenAddPartner}
                  title={t('nav.addCsr')}
                  aria-label={t('nav.addCsr')}
                  className="hidden sm:inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[#039583]" />
                  <span className="hidden sm:inline">{t('nav.addCsr')}</span>
                </button>

                <button
                  onClick={onOpenQuickOutreach}
                  className="hidden lg:inline-flex items-center gap-2 px-3 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-[#023b77] to-[#039583] hover:opacity-90 transition-all shadow-xs cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-white" />
                  <span>{t('nav.whatsapp')}</span>
                </button>
              </>
            )}

            {/* Payments received at the gate (Gate Register tool) */}
            <NotificationBell />

            <div className="relative">
              <button
                onClick={() => {
                  setShowAccountMenu(!showAccountMenu);
                  setShowLangMenu(false);
                }}
                className="flex items-center gap-2 px-2 sm:px-3 py-1.5 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 text-xs font-medium text-slate-800 transition-colors cursor-pointer"
              >
                <div className={`p-1 text-white bg-[#023b77]`}>
                  <ShieldCheck className="w-3.5 h-3.5" />
                </div>
                <div className="hidden sm:flex flex-col text-left">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-900 leading-tight">
                      {tv(user.name || user.role)}
                    </span>
                    <span className={`text-[9px] font-bold px-1.5 py-0.2 bg-[#023b77]/10 text-[#023b77]`}>
                      {tv(user.role)}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-500 font-semibold leading-tight font-mono">
                    {user.email}
                  </span>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 sm:ml-1" />
              </button>

              {showAccountMenu && (
                <div className="absolute right-0 mt-2 w-52 bg-white border border-slate-200 shadow-xl py-1.5 z-50 text-xs">
                  <div className="px-3 py-2 border-b border-slate-100">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      {tr('Active Account', 'सक्रिय खाते')}
                    </p>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <p className="text-xs text-slate-900 font-bold truncate">
                        {tv(user.name || user.role)}
                      </p>
                      <span className={`text-[9px] font-bold px-1.5 py-0.2 bg-[#023b77]/10 text-[#023b77]`}>
                        {tv(user.role)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 font-mono truncate">{user.email}</p>
                  </div>

                  <div className="pt-1">
                    <button
                      onClick={() => {
                        setShowAccountMenu(false);
                        setShowPasswordForm(true);
                      }}
                      className="w-full text-left px-3.5 py-2 flex items-center gap-2 text-slate-700 hover:bg-slate-50 transition-colors font-semibold cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>{tr('Change password', 'पासवर्ड बदला')}</span>
                    </button>
                    <button
                      onClick={() => {
                        setShowAccountMenu(false);
                        onLogout();
                      }}
                      className="w-full text-left px-3.5 py-2 flex items-center gap-2 text-rose-600 hover:bg-rose-50 transition-colors font-semibold cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>{tr('Sign Out', 'बाहेर पडा')}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {showPasswordForm && <ChangePasswordDialog onClose={() => setShowPasswordForm(false)} />}

        {onOpenMenu && (
          <button
            onClick={onOpenMenu}
            aria-label={tr('Open menu', 'मेनू उघडा')}
            className="md:hidden p-2 -mr-1 text-slate-700 hover:bg-slate-100 border border-slate-200"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}
      </div>
    </header>
  );
};

/** The signed-in user changes their own password. */
const ChangePasswordDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { tr } = useLanguage();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (next !== repeat) {
      setError(tr('The two new passwords are not the same.', 'दोन्ही नवीन पासवर्ड सारखे नाहीत.'));
      return;
    }
    setBusy(true);
    try {
      await api.changePassword(current, next);
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const field = 'w-full px-3 py-2 border border-slate-300 focus:outline-none focus:border-[#039583]';
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4" onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="w-full max-w-sm bg-white border border-slate-200 shadow-xl p-5 space-y-3 text-xs">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-slate-900">{tr('Change password', 'पासवर्ड बदला')}</h2>
          <button type="button" onClick={onClose} aria-label={tr('Close', 'बंद करा')} className="text-slate-400 hover:text-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>
        {done ? (
          <>
            <p className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800">{tr('Your password has been changed.', 'तुमचा पासवर्ड बदलला आहे.')}</p>
            <button type="button" onClick={onClose} className="w-full py-2 bg-[#023b77] text-white font-bold">{tr('Done', 'झाले')}</button>
          </>
        ) : (
          <>
            <label className="block font-bold text-slate-700">
              {tr('Current password', 'सध्याचा पासवर्ड')}
              <input type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} className={`${field} mt-1 font-normal`} />
            </label>
            <label className="block font-bold text-slate-700">
              {tr('New password (8+ characters)', 'नवीन पासवर्ड (८+ अक्षरे)')}
              <input type="password" autoComplete="new-password" required minLength={8} value={next} onChange={(e) => setNext(e.target.value)} className={`${field} mt-1 font-normal`} />
            </label>
            <label className="block font-bold text-slate-700">
              {tr('New password again', 'नवीन पासवर्ड पुन्हा')}
              <input type="password" autoComplete="new-password" required minLength={8} value={repeat} onChange={(e) => setRepeat(e.target.value)} className={`${field} mt-1 font-normal`} />
            </label>
            {error && <p className="p-2.5 bg-rose-50 border border-rose-200 text-rose-800">{error}</p>}
            <button type="submit" disabled={busy} className="w-full py-2 bg-[#023b77] text-white font-bold disabled:opacity-60">
              {tr('Change password', 'पासवर्ड बदला')}
            </button>
          </>
        )}
      </form>
    </div>
  );
};
