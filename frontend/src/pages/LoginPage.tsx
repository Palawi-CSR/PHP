import React, { useState } from 'react';
import { Eye, EyeOff, Loader2, LogIn, ShieldCheck, UserRound } from 'lucide-react';
import { User, UserRole } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { api } from '../services/api';

interface LoginPageProps {
  onLoginSuccess: (user: User) => void;
}

/** Sign-in: separate Admin and Employee logins, each with email and password. */
export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess }) => {
  const { language, setLanguage, tr } = useLanguage();
  const [role, setRole] = useState<UserRole>('Employee');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const user = await api.login(email.trim(), password);
      // Each login is for its own kind of account.
      if (user.role !== role) {
        api.logout();
        setError(
          user.role === 'Admin'
            ? tr('This is an admin account. Use the Admin login.', 'हे प्रशासक खाते आहे. प्रशासक लॉगिन वापरा.')
            : tr('This is an employee account. Use the Employee login.', 'हे कर्मचारी खाते आहे. कर्मचारी लॉगिन वापरा.'),
        );
        return;
      }
      onLoginSuccess(user);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const tabs: { id: UserRole; label: string; icon: React.ElementType; hint: string }[] = [
    {
      id: 'Employee',
      label: tr('Employee login', 'कर्मचारी लॉगिन'),
      icon: UserRound,
      hint: tr('Donations, receipts, birthdays and WhatsApp', 'देणग्या, पावत्या, वाढदिवस व व्हॉट्सॲप'),
    },
    {
      id: 'Admin',
      label: tr('Admin login', 'प्रशासक लॉगिन'),
      icon: ShieldCheck,
      hint: tr('Full access, including accounts and reports', 'खाती व अहवालांसह पूर्ण प्रवेश'),
    },
  ];
  const active = tabs.find((t) => t.id === role)!;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-center items-center p-4 sm:p-6 selection:bg-[#039583] selection:text-white">
      <div className="w-full max-w-md space-y-6">
        {/* Language toggle (the navbar is not shown on this screen) */}
        <div className="flex justify-end">
          <div className="inline-flex p-0.5 bg-slate-100 border border-slate-200 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`px-3 py-1 transition-colors ${language === 'en' ? 'bg-white text-[#039583] shadow-xs' : 'text-slate-500'}`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLanguage('mr')}
              className={`px-3 py-1 transition-colors ${language === 'mr' ? 'bg-white text-[#039583] shadow-xs' : 'text-slate-500'}`}
            >
              मराठी
            </button>
          </div>
        </div>

        {/* Brand */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-white border border-slate-200 p-1 shadow-md mb-2 overflow-hidden">
            <img src="/logo.png" alt={tr('Palawi Logo', 'पालवी लोगो')} className="w-full h-full object-contain" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-[#023b77]">{tr('PHP Office', 'पीएचपी ऑफिस')}</h1>
          <p className="text-xs text-slate-500">{tr('Pandharpur Center • A Touch of Life', 'पंढरपूर केंद्र • जीवनाचा स्पर्श')}</p>
        </div>

        <div className="bg-white border border-slate-200/90 shadow-sm">
          {/* Two logins */}
          <div className="grid grid-cols-2 border-b border-slate-200" role="tablist">
            {tabs.map((t) => {
              const Icon = t.icon;
              const selected = t.id === role;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => {
                    setRole(t.id);
                    setError('');
                  }}
                  className={`flex items-center justify-center gap-2 py-3 text-sm font-bold border-b-2 transition-colors ${
                    selected ? 'border-[#039583] text-[#023b77] bg-white' : 'border-transparent text-slate-500 bg-slate-50 hover:text-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {t.label}
                </button>
              );
            })}
          </div>

          <form onSubmit={submit} className="p-6 space-y-4 text-sm">
            <p className="text-xs text-slate-500">{active.hint}</p>

            <div>
              <label htmlFor="login-email" className="block text-xs font-bold text-slate-700 mb-1">
                {tr('Email', 'ईमेल')}
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 focus:outline-none focus:border-[#039583]"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-bold text-slate-700 mb-1">
                {tr('Password', 'पासवर्ड')}
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 pr-10 border border-slate-300 focus:outline-none focus:border-[#039583]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? tr('Hide password', 'पासवर्ड लपवा') : tr('Show password', 'पासवर्ड दाखवा')}
                  className="absolute right-0 top-0 h-full px-3 text-slate-500 hover:text-slate-800"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && <p className="p-2.5 text-xs bg-rose-50 border border-rose-200 text-rose-800">{error}</p>}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 bg-[#023b77] hover:bg-[#023b77]/90 text-white font-bold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
              {role === 'Admin' ? tr('Sign in as admin', 'प्रशासक म्हणून साइन इन करा') : tr('Sign in', 'साइन इन करा')}
            </button>

            <p className="text-[11px] text-slate-400 text-center">
              {tr('Forgot your password? Ask an admin to reset it.', 'पासवर्ड विसरलात? प्रशासकाला तो बदलायला सांगा.')}
            </p>
          </form>
        </div>
      </div>
    </div>
  );
};
