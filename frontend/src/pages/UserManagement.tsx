import React, { useEffect, useState } from 'react';
import { KeyRound, Loader2, Plus, ShieldCheck, UserRound, Users } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { api } from '../services/api';
import { User, UserRole } from '../types';

const input = 'w-full px-2.5 py-1.5 border border-slate-300 bg-white focus:outline-none focus:border-[#039583]';

const shortDate = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

/** Admin: PHP Office sign-in accounts. Add, change role, reset password, disable. */
export const UserManagement: React.FC<{ currentUser: User }> = ({ currentUser }) => {
  const { tr } = useLanguage();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('Employee');
  const [password, setPassword] = useState('');
  const [adding, setAdding] = useState(false);

  const [resetFor, setResetFor] = useState<User | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const load = async () => {
    try {
      setUsers(await api.getUsers());
      setError('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const flash = (text: string) => {
    setMessage(text);
    setTimeout(() => setMessage(''), 4000);
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setAdding(true);
    try {
      const user = await api.createUser({ name: name.trim(), email: email.trim(), role, password });
      setUsers((list) => [...list, user]);
      setName('');
      setEmail('');
      setPassword('');
      setRole('Employee');
      flash(tr(`Account added for ${user.name}. Give them the password.`, `${user.name} यांचे खाते जोडले. त्यांना पासवर्ड द्या.`));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setAdding(false);
    }
  };

  const change = async (user: User, changes: { role?: UserRole; active?: boolean }) => {
    setError('');
    try {
      const updated = await api.updateUser(user.id, changes);
      setUsers((list) => list.map((u) => (u.id === user.id ? updated : u)));
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const resetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetFor) return;
    setError('');
    try {
      await api.resetUserPassword(resetFor.id, newPassword);
      flash(tr(`New password set for ${resetFor.name}.`, `${resetFor.name} यांचा नवीन पासवर्ड ठेवला.`));
      setResetFor(null);
      setNewPassword('');
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="p-3 sm:p-6 space-y-4 sm:space-y-6 bg-slate-50 text-slate-900 min-h-[calc(100vh-61px)] font-sans text-xs">
      <div className="border-b border-slate-200 pb-4">
        <div className="font-semibold text-[#039583] flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5" />
          <span>{tr('Admin only', 'फक्त प्रशासक')}</span>
        </div>
        <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight mt-0.5">{tr('Users', 'वापरकर्ते')}</h1>
        <p className="text-slate-500 mt-1">
          {tr(
            'Employees can open the dashboard, donations, receipts, birthdays and WhatsApp. Admins can open everything, including this screen.',
            'कर्मचारी डॅशबोर्ड, देणग्या, पावत्या, वाढदिवस व व्हॉट्सॲप उघडू शकतात. प्रशासक ही स्क्रीनसह सर्व काही उघडू शकतात.',
          )}
        </p>
      </div>

      {error && <p className="p-2.5 bg-rose-50 border border-rose-200 text-rose-800">{error}</p>}
      {message && <p className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800">{message}</p>}

      {/* Add an account */}
      <form onSubmit={add} className="bg-white border border-slate-200 p-4 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
        <div>
          <label className="block font-bold text-slate-700 mb-1">{tr('Name', 'नाव')}</label>
          <input className={input} required value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className="block font-bold text-slate-700 mb-1">{tr('Email', 'ईमेल')}</label>
          <input className={input} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label className="block font-bold text-slate-700 mb-1">{tr('Login', 'लॉगिन')}</label>
          <select className={input} value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
            <option value="Employee">{tr('Employee', 'कर्मचारी')}</option>
            <option value="Admin">{tr('Admin', 'प्रशासक')}</option>
          </select>
        </div>
        <div>
          <label className="block font-bold text-slate-700 mb-1">{tr('Password (8+ characters)', 'पासवर्ड (८+ अक्षरे)')}</label>
          <input className={input} type="text" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <button
          type="submit"
          disabled={adding}
          className="px-4 py-2 bg-[#039583] hover:bg-[#039583]/90 text-white font-bold flex items-center justify-center gap-1.5 disabled:opacity-60"
        >
          {adding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
          {tr('Add account', 'खाते जोडा')}
        </button>
      </form>

      {/* Accounts */}
      <div className="bg-white border border-slate-200 shadow-xs overflow-x-auto">
        {loading ? (
          <p className="p-4 text-slate-500 flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> {tr('Loading…', 'लोड होत आहे…')}
          </p>
        ) : (
          <table className="w-full min-w-[640px]">
            <thead className="bg-slate-50 text-left text-slate-500">
              <tr>
                <th className="p-3">{tr('Name', 'नाव')}</th>
                <th className="p-3">{tr('Login', 'लॉगिन')}</th>
                <th className="p-3">{tr('Last sign-in', 'शेवटचे साइन इन')}</th>
                <th className="p-3">{tr('Status', 'स्थिती')}</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => {
                const self = u.id === currentUser.id;
                return (
                  <tr key={u.id} className={u.active ? '' : 'text-slate-400'}>
                    <td className="p-3">
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        {u.role === 'Admin' ? <ShieldCheck className="w-3.5 h-3.5 text-[#023b77]" /> : <UserRound className="w-3.5 h-3.5 text-[#039583]" />}
                        {u.name}
                        {self && <span className="text-[10px] font-normal text-slate-400">({tr('you', 'तुम्ही')})</span>}
                      </div>
                      <div className="font-mono text-slate-500">{u.email}</div>
                    </td>
                    <td className="p-3">
                      <select
                        className="px-2 py-1 border border-slate-300 bg-white"
                        value={u.role}
                        onChange={(e) => change(u, { role: e.target.value as UserRole })}
                      >
                        <option value="Employee">{tr('Employee', 'कर्मचारी')}</option>
                        <option value="Admin">{tr('Admin', 'प्रशासक')}</option>
                      </select>
                    </td>
                    <td className="p-3">{shortDate(u.lastLoginAt)}</td>
                    <td className="p-3">
                      {u.active ? (
                        <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 font-bold">{tr('Active', 'सक्रिय')}</span>
                      ) : (
                        <span className="px-2 py-0.5 bg-slate-100 text-slate-500 font-bold">{tr('Disabled', 'बंद')}</span>
                      )}
                    </td>
                    <td className="p-3">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <button
                          onClick={() => {
                            setResetFor(u);
                            setNewPassword('');
                          }}
                          className="px-2 py-1 border border-slate-300 hover:bg-slate-50 font-semibold flex items-center gap-1"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          {tr('Reset password', 'पासवर्ड बदला')}
                        </button>
                        {!self && (
                          <button
                            onClick={() => change(u, { active: !u.active })}
                            className={`px-2 py-1 font-semibold border ${
                              u.active ? 'border-rose-200 text-rose-700 hover:bg-rose-50' : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                            }`}
                          >
                            {u.active ? tr('Disable', 'बंद करा') : tr('Enable', 'सुरू करा')}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {resetFor && (
        <form onSubmit={resetPassword} className="bg-white border border-[#039583] p-4 shadow-xs flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[220px]">
            <label className="block font-bold text-slate-700 mb-1">
              {tr(`New password for ${resetFor.name}`, `${resetFor.name} यांचा नवीन पासवर्ड`)}
            </label>
            <input className={input} type="text" autoComplete="new-password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
          </div>
          <button type="submit" className="px-4 py-2 bg-[#023b77] text-white font-bold">
            {tr('Set password', 'पासवर्ड ठेवा')}
          </button>
          <button type="button" onClick={() => setResetFor(null)} className="px-4 py-2 bg-slate-100 font-bold">
            {tr('Cancel', 'रद्द करा')}
          </button>
        </form>
      )}
    </div>
  );
};
