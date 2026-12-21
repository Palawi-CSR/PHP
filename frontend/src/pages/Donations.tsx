import React, { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  AlertTriangle,
  BarChart3,
  Cake,
  Download,
  FileUp,
  GitMerge,
  IndianRupee,
  Loader2,
  Search,
  Users,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { api } from '../services/api';
import { useIsMobile } from '../hooks/useIsMobile';
import {
  DonationImportResult,
  DonationOptions,
  DonationReport,
  DonationSearchResult,
  DonationSplit,
  DonationSummary,
  DonorBirthday,
  DonorBirthdays,
  DuplicateDonorGroup,
} from '../types';

export type DonationView = 'search' | 'report' | 'birthdays' | 'duplicates' | 'import';

/** Sidebar item id -> donation view. Each one is its own menu item, as in CharityERP. */
export const DONATION_VIEWS: Record<string, DonationView> = {
  'search-donation': 'search',
  'donation-report': 'report',
  birthdays: 'birthdays',
  'merge-donor': 'duplicates',
  'import-donations': 'import',
};

// ---------------------------------------------------------------- helpers

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => isoDay(new Date());
const daysAgo = (n: number) => isoDay(new Date(Date.now() - n * 86_400_000));
const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_MR = ['जाने', 'फेब्रु', 'मार्च', 'एप्रि', 'मे', 'जून', 'जुलै', 'ऑग', 'सप्टें', 'ऑक्टो', 'नोव्हें', 'डिसें'];
/** "2026-12-17" -> "17 Dec 2026" */
const showDate = (iso: string | null | undefined, mr = false) => {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${(mr ? MONTHS_MR : MONTHS)[m - 1]} ${y}`;
};

/** Save rows as a CSV file that Excel opens with Marathi text intact. */
const downloadCsv = (fileName: string, rows: (string | number | null | undefined)[][]) => {
  const cell = (v: string | number | null | undefined) => {
    const text = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const blob = new Blob(['\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: fileName });
  link.click();
  URL.revokeObjectURL(url);
};

const input =
  'w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-[#039583]';
const card = 'p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-xs';

const ErrorNote: React.FC<{ message: string }> = ({ message }) => (
  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
    <AlertTriangle className="w-4 h-4 shrink-0" />
    {message}
  </div>
);

const Loading: React.FC<{ label: string }> = ({ label }) => (
  <div className="p-10 flex items-center justify-center gap-2 text-xs text-slate-500">
    <Loader2 className="w-4 h-4 animate-spin" />
    {label}
  </div>
);

// ---------------------------------------------------------------- page

interface DonationsProps {
  view: DonationView;
}

/** One donation screen (search, report, birthdays, merge, import), opened from its own sidebar item. */
export const Donations: React.FC<DonationsProps> = ({ view }) => {
  const { tr } = useLanguage();
  const [refreshKey, setRefreshKey] = useState(0); // bumped after a merge

  const headings: Record<DonationView, { title: string; subtitle: string; icon: React.ElementType }> = {
    search: {
      title: tr('Search Donation', 'देणगी शोधा'),
      subtitle: tr('Donations imported from CharityERP, together with receipts issued in PHP Office', 'CharityERP मधून आयात केलेल्या देणग्या आणि पीएचपी ऑफिसमधील पावत्या'),
      icon: Search,
    },
    report: {
      title: tr('Donation Report', 'देणगी अहवाल'),
      subtitle: tr('Totals for a period, split by cause, payment mode and centre', 'कालावधीची एकूण रक्कम, कारण, पेमेंट पद्धत व केंद्रानुसार'),
      icon: BarChart3,
    },
    birthdays: {
      title: tr('Birthdays', 'वाढदिवस'),
      subtitle: tr('Donors with a birthday today, this week, this month or in a date range', 'आज, या आठवड्यात, या महिन्यात किंवा निवडलेल्या कालावधीत वाढदिवस असलेले दाते'),
      icon: Cake,
    },
    duplicates: {
      title: tr('Merge Donor', 'दाते एकत्र करा'),
      subtitle: tr('Find donors entered more than once and merge them into one record', 'एकापेक्षा जास्त वेळा नोंदवलेले दाते शोधा आणि एकाच नोंदीत एकत्र करा'),
      icon: GitMerge,
    },
    import: {
      title: tr('Import from CharityERP', 'CharityERP मधून आयात'),
      subtitle: tr('Upload CharityERP Excel or CSV exports to update donations and donors', 'देणग्या व दाते अद्ययावत करण्यासाठी CharityERP मधील Excel किंवा CSV फाइल अपलोड करा'),
      icon: FileUp,
    },
  };
  const { title, subtitle, icon: Icon } = headings[view];

  return (
    <div className="p-3 sm:p-6 space-y-4 sm:space-y-6 bg-slate-50 text-slate-900 min-h-[calc(100vh-61px)] font-sans">
      <div className="border-b border-slate-200 pb-4 flex items-center gap-3">
        <div className="p-2 rounded-xl bg-gradient-to-tr from-[#023b77] to-[#039583] text-white">
          <Icon className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">{title}</h1>
          <p className="text-xs text-slate-500 font-medium mt-0.5">{subtitle}</p>
        </div>
      </div>

      {view === 'search' && <DonationSearch />}
      {view === 'report' && <Report />}
      {view === 'birthdays' && <Birthdays />}
      {view === 'duplicates' && <Duplicates key={refreshKey} onMerged={() => setRefreshKey((k) => k + 1)} />}
      {view === 'import' && <ImportPanel />}
    </div>
  );
};

// ---------------------------------------------------------------- overview

/** Today / month / financial-year cards, shared with the dashboard. */
export const DonationTotals: React.FC<{ summary: DonationSummary }> = ({ summary }) => {
  const { tr, language } = useLanguage();
  const mr = language === 'mr';
  const [y, m] = summary.date.split('-').map(Number);
  const items = [
    { letter: 'D', value: summary.today, label: tr(`Today, ${showDate(summary.date)}`, `आज, ${showDate(summary.date, true)}`) },
    { letter: 'M', value: summary.month, label: `${(mr ? MONTHS_MR : MONTHS)[m - 1]} ${y}` },
    { letter: 'Y', value: summary.year, label: tr(`Financial year 20${summary.fy}`, `आर्थिक वर्ष 20${summary.fy}`) },
  ];
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {items.map(({ letter, value, label }) => (
        <div key={letter} className={`${card} flex items-center gap-4`}>
          <div className="w-11 h-11 shrink-0 rounded-xl bg-gradient-to-tr from-[#023b77] to-[#039583] text-white text-xl font-extrabold flex items-center justify-center">
            {letter}
          </div>
          <div className="min-w-0">
            <div className="text-xl font-extrabold font-mono tabular-nums text-slate-900">{rupees(value.amount)}</div>
            <div className="text-[11px] text-slate-600 font-semibold truncate">{label}</div>
            <div className="text-[10px] text-slate-400">{tr(`${value.count} donations`, `${value.count} देणग्या`)}</div>
          </div>
        </div>
      ))}
      <div className={`${card} flex items-center gap-4`}>
        <div className="w-11 h-11 shrink-0 rounded-xl bg-[#039583]/15 text-[#039583] flex items-center justify-center">
          <Users className="w-5 h-5" />
        </div>
        <div>
          <div className="text-xl font-extrabold font-mono tabular-nums text-slate-900">{summary.donorCount.toLocaleString('en-IN')}</div>
          <div className="text-[11px] text-slate-600 font-semibold">{tr('Donors', 'दाते')}</div>
          <div className="text-[10px] text-slate-400">
            {tr(`${summary.centres.length} collection centres`, `${summary.centres.length} संकलन केंद्रे`)}
          </div>
        </div>
      </div>
    </div>
  );
};

/** CharityERP-style admin dashboard block: D/M/Y cards plus monthly and new-donor charts. */
export const DonationOverview: React.FC<{ summary: DonationSummary; onImport: () => void }> = ({ summary, onImport }) => {
  const { tr, language } = useLanguage();
  const mr = language === 'mr';
  const isMobile = useIsMobile();
  // Show every month, slanted so all 12 labels fit even in a narrow chart.
  const monthAxis = {
    dataKey: 'label',
    stroke: '#94a3b8',
    fontSize: 10,
    tickLine: false,
    interval: 0,
    angle: -45,
    textAnchor: 'end' as const,
    height: 44,
  };

  const chartData = summary.monthly.map((m) => {
    const [y, mo] = m.month.split('-').map(Number);
    return { ...m, label: `${(mr ? MONTHS_MR : MONTHS)[mo - 1]} ${String(y).slice(2)}` };
  });
  const tooltip = { backgroundColor: '#ffffff', borderColor: '#e2e8f0', borderRadius: '12px', fontSize: '12px', color: '#0f172a' };

  return (
    <div className="space-y-6">
      {summary.importedDonations === 0 && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
          <span>
            {tr(
              'No CharityERP donations imported yet, so these figures only include receipts issued in PHP Office.',
              'अजून CharityERP मधील देणग्या आयात केलेल्या नाहीत; ही आकडेवारी फक्त पीएचपी ऑफिसमधील पावत्यांची आहे.',
            )}
          </span>
          <button onClick={onImport} className="px-3 py-1.5 rounded-lg bg-slate-800 text-white font-semibold cursor-pointer whitespace-nowrap">
            {tr('Import from CharityERP', 'CharityERP मधून आयात करा')}
          </button>
        </div>
      )}

      <DonationTotals summary={summary} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className={card}>
          <h2 className="text-sm font-bold text-slate-900">{tr('Donations by month', 'महिन्यानुसार देणग्या')}</h2>
          <p className="text-[11px] text-slate-500 mb-3">{tr('Amount received, last 12 months', 'मिळालेली रक्कम, मागील १२ महिने')}</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 5, right: 12, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis {...monthAxis} />
                <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} width={isMobile ? 44 : 55} tickFormatter={(v) => (v >= 100000 ? `₹${(v / 100000).toFixed(1)}L` : `₹${Math.round(v / 1000)}k`)} />
                <Tooltip
                  contentStyle={tooltip}
                  formatter={(value: any, _name: any, item: any) => [`${rupees(Number(value))} · ${item.payload.count} ${tr('donations', 'देणग्या')}`, tr('Received', 'मिळाले')]}
                />
                <Bar dataKey="amount" fill="#023b77" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className={card}>
          <h2 className="text-sm font-bold text-slate-900">{tr('New donors', 'नवीन दाते')}</h2>
          <p className="text-[11px] text-slate-500 mb-3">{tr('Donors giving for the first time, by month', 'पहिल्यांदा देणगी देणारे दाते, महिन्यानुसार')}</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 5, right: 12, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis {...monthAxis} />
                <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} width={30} allowDecimals={false} />
                <Tooltip contentStyle={tooltip} formatter={(value: any) => [value, tr('New donors', 'नवीन दाते')]} />
                <Bar dataKey="newDonors" fill="#039583" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
      {summary.lastDonation && (
        <p className="text-[11px] text-slate-500">
          {tr(`Latest donation in the data: ${showDate(summary.lastDonation)}.`, `माहितीतील शेवटची देणगी: ${showDate(summary.lastDonation, true)}.`)}{' '}
          {tr('Import a newer CharityERP export to bring the figures up to date.', 'आकडे अद्ययावत करण्यासाठी CharityERP मधील नवीन माहिती आयात करा.')}
        </p>
      )}
    </div>
  );
};

// ---------------------------------------------------------------- search

const emptyFilters = () => ({
  number: '',
  donor: '',
  minAmount: '',
  maxAmount: '',
  cause: '',
  mode: '',
  centre: '',
  status: '',
  from: daysAgo(30),
  to: today(),
  txnRef: '',
  remark: '',
});

const DonationSearch: React.FC = () => {
  const { tr, language } = useLanguage();
  const mr = language === 'mr';
  const [filters, setFilters] = useState(emptyFilters);
  const [options, setOptions] = useState<DonationOptions>({ causes: [], modes: [], centres: [], statuses: [] });
  const [result, setResult] = useState<DonationSearchResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (f = filters) => {
    setBusy(true);
    setError('');
    try {
      setResult(await api.searchDonations({ ...f, limit: '2000' }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    api.getDonationOptions().then(setOptions).catch(() => undefined);
    run();
  }, []);

  const set = (field: keyof ReturnType<typeof emptyFilters>) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setFilters({ ...filters, [field]: e.target.value });

  const field = (label: string, control: React.ReactNode) => (
    <label className="space-y-1 text-[11px] font-semibold text-slate-600">
      <span>{label}</span>
      {control}
    </label>
  );
  const select = (key: 'cause' | 'mode' | 'centre' | 'status', all: string, list: string[]) => (
    <select value={filters[key]} onChange={set(key)} className={input}>
      <option value="">{all}</option>
      {list.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  );

  const exportCsv = () =>
    result &&
    downloadCsv(`donations-${filters.from || 'all'}-to-${filters.to || 'all'}.csv`, [
      ['Date', 'Donor', 'Amount', 'Mode', 'Cause', 'Centre', 'DRID', 'Receipt No.', 'Txn / Cheque No.', 'Bank', 'Status', 'Remark', 'Source'],
      ...result.rows.map((d) => [d.date, d.donorName, d.amount, d.mode, d.cause, d.centre, d.drid, d.receiptNo, d.txnRef, d.bank, d.status, d.remark, d.source === 'receipt' ? 'PHP Office receipt' : 'CharityERP']),
    ]);

  return (
    <div className="space-y-4">
      <form
        className={`${card} space-y-4`}
        onSubmit={(e) => {
          e.preventDefault();
          run();
        }}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {field(tr('DRID / Receipt No.', 'DRID / पावती क्र.'), <input value={filters.number} onChange={set('number')} className={input} />)}
          {field(tr('Donor (name, mobile or PAN)', 'दाता (नाव, मोबाईल किंवा PAN)'), <input value={filters.donor} onChange={set('donor')} className={input} />)}
          {field(
            tr('Amount range (₹)', 'रक्कम (₹)'),
            <div className="flex gap-2">
              <input type="number" min={0} placeholder={tr('Min', 'किमान')} value={filters.minAmount} onChange={set('minAmount')} className={input} />
              <input type="number" min={0} placeholder={tr('Max', 'कमाल')} value={filters.maxAmount} onChange={set('maxAmount')} className={input} />
            </div>,
          )}
          {field(
            tr('Period', 'कालावधी'),
            <div className="flex gap-2">
              <input type="date" value={filters.from} max={filters.to || undefined} onChange={set('from')} className={input} />
              <input type="date" value={filters.to} min={filters.from || undefined} onChange={set('to')} className={input} />
            </div>,
          )}
          {field(tr('Cause', 'कारण'), select('cause', tr('All causes', 'सर्व कारणे'), options.causes))}
          {field(tr('Mode', 'पद्धत'), select('mode', tr('All modes', 'सर्व पद्धती'), options.modes))}
          {field(tr('Collection centre', 'संकलन केंद्र'), select('centre', tr('All centres', 'सर्व केंद्रे'), options.centres))}
          {field(tr('Status', 'स्थिती'), select('status', tr('Any status', 'कोणतीही स्थिती'), options.statuses))}
          {field(tr('Transaction number', 'व्यवहार क्रमांक'), <input value={filters.txnRef} onChange={set('txnRef')} placeholder="Cheque / DD / Ref / UTR" className={input} />)}
          {field(tr('Remark', 'शेरा'), <input value={filters.remark} onChange={set('remark')} className={input} />)}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button type="submit" disabled={busy} className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg font-semibold cursor-pointer disabled:opacity-60">
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
            {tr('Search', 'शोधा')}
          </button>
          <button
            type="button"
            onClick={() => {
              const cleared = { ...emptyFilters(), from: '', to: '' };
              setFilters(cleared);
              run(cleared);
            }}
            className="flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            {tr('Clear (all dates)', 'साफ करा (सर्व तारखा)')}
          </button>
        </div>
      </form>

      {error && <ErrorNote message={error} />}
      {result && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="p-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-slate-800">
              {tr(`${result.total} donations · ${rupees(result.amount)}`, `${result.total} देणग्या · ${rupees(result.amount)}`)}
              {result.total > result.rows.length && (
                <span className="font-normal text-slate-500"> {tr(`(first ${result.rows.length} shown)`, `(पहिल्या ${result.rows.length} दाखवल्या)`)}</span>
              )}
            </span>
            {result.rows.length > 0 && (
              <button onClick={exportCsv} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer">
                <Download className="w-3.5 h-3.5" />
                {tr('Export for Excel', 'Excel साठी निर्यात')}
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-800">
              <thead className="bg-slate-100 border-b border-slate-200 text-slate-700 font-bold uppercase text-[10px]">
                <tr>
                  <th className="py-3 px-4">{tr('Date', 'दिनांक')}</th>
                  <th className="py-3 px-4">{tr('Donor', 'दाता')}</th>
                  <th className="py-3 px-4 text-right">{tr('Amount', 'रक्कम')}</th>
                  <th className="py-3 px-4">{tr('Mode', 'पद्धत')}</th>
                  <th className="py-3 px-4">{tr('Cause', 'कारण')}</th>
                  <th className="py-3 px-4">{tr('Number / Bank', 'क्रमांक / बँक')}</th>
                  <th className="py-3 px-4">{tr('Centre', 'केंद्र')}</th>
                  <th className="py-3 px-4">{tr('Status', 'स्थिती')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {result.rows.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50 align-top">
                    <td className="py-2.5 px-4 font-mono whitespace-nowrap">{showDate(d.date, mr)}</td>
                    <td className="py-2.5 px-4">
                      <div className="font-semibold">{d.donorName}</div>
                      <div className="text-[10px] text-slate-400 font-mono">{[d.drid && `DRID ${d.drid}`, d.receiptNo].filter(Boolean).join(' · ')}</div>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold whitespace-nowrap">{rupees(d.amount)}</td>
                    <td className="py-2.5 px-4 whitespace-nowrap">{d.mode}</td>
                    <td className="py-2.5 px-4">{d.cause}</td>
                    <td className="py-2.5 px-4 font-mono text-[11px]">
                      {d.txnRef || '—'}
                      {d.bank && <div className="text-slate-500">{d.bank}</div>}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{d.centre || '—'}</td>
                    <td className="py-2.5 px-4 text-slate-600">{d.status || '—'}</td>
                  </tr>
                ))}
                {result.rows.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-500">
                      {tr('No donations match this search.', 'या शोधाशी जुळणाऱ्या देणग्या नाहीत.')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------- report

const Report: React.FC = () => {
  const { tr } = useLanguage();
  const [from, setFrom] = useState(daysAgo(30));
  const [to, setTo] = useState(today());
  const [report, setReport] = useState<DonationReport | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    if (!from || !to || from > to) return;
    setBusy(true);
    setError('');
    try {
      setReport(await api.getDonationReport(from, to));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    load();
  }, [from, to]);

  const presets = useMemo(() => {
    const now = new Date();
    const fyStart = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    return [
      { label: tr('Last 30 days', 'मागील ३० दिवस'), from: daysAgo(30), to: today() },
      { label: tr('This month', 'हा महिना'), from: isoDay(new Date(now.getFullYear(), now.getMonth(), 1)), to: today() },
      { label: tr('This financial year', 'हे आर्थिक वर्ष'), from: `${fyStart}-04-01`, to: today() },
      { label: tr('Last financial year', 'मागील आर्थिक वर्ष'), from: `${fyStart - 1}-04-01`, to: `${fyStart}-03-31` },
    ];
  }, [tr]);

  const exportCsv = () => {
    if (!report) return;
    const section = (title: string, rows: DonationSplit[]) => [[title], ['Name', 'Amount', 'Donations', 'Percentage'], ...rows.map((r) => [r.name, r.amount, r.count, `${r.percent}%`]), []];
    downloadCsv(`donation-report-${report.from}-to-${report.to}.csv`, [
      ['Donation report', `${report.from} to ${report.to}`],
      ['Total received', report.total],
      ['Average per donation', report.average],
      ['Number of donations', report.count],
      [],
      ...section('Cause wise', report.byCause),
      ...section('Mode wise', report.byMode),
      ...section('Centre wise', report.byCentre),
    ]);
  };

  const splitTable = (title: string, rows: DonationSplit[], nameLabel: string) => (
    <div className={card}>
      <h2 className="text-sm font-bold text-slate-900 mb-3">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-xs text-slate-500">{tr('No donations in this period.', 'या कालावधीत देणग्या नाहीत.')}</p>
      ) : (
        <table className="w-full text-xs text-slate-800">
          <thead className="text-[10px] uppercase text-slate-500 font-bold text-left">
            <tr>
              <th className="pb-2">{nameLabel}</th>
              <th className="pb-2 text-right">{tr('Amount', 'रक्कम')}</th>
              <th className="pb-2 text-right w-16">{tr('Count', 'संख्या')}</th>
              <th className="pb-2 pl-4 w-40">%</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.name}>
                <td className="py-2 font-semibold">{r.name}</td>
                <td className="py-2 text-right font-mono">{rupees(r.amount)}</td>
                <td className="py-2 text-right font-mono text-slate-500">{r.count}</td>
                <td className="py-2 pl-4">
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full bg-[#039583]" style={{ width: `${Math.min(100, r.percent)}%` }} />
                    </div>
                    <span className="font-mono text-[11px] w-12 text-right">{r.percent}%</span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className={`${card} flex flex-wrap items-end gap-3 text-xs`}>
        <label className="space-y-1 font-semibold text-slate-600">
          <span>{tr('From', 'पासून')}</span>
          <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className={input} />
        </label>
        <label className="space-y-1 font-semibold text-slate-600">
          <span>{tr('To', 'पर्यंत')}</span>
          <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className={input} />
        </label>
        <div className="flex flex-wrap gap-1.5">
          {presets.map((p) => (
            <button
              key={p.label}
              onClick={() => {
                setFrom(p.from);
                setTo(p.to);
              }}
              className={`px-2.5 py-1.5 rounded-lg border cursor-pointer ${from === p.from && to === p.to ? 'bg-slate-800 border-slate-800 text-white' : 'border-slate-200 text-slate-700 hover:bg-slate-100'}`}
            >
              {p.label}
            </button>
          ))}
        </div>
        {busy && <Loader2 className="w-4 h-4 animate-spin text-slate-400" />}
        {report && report.count > 0 && (
          <button onClick={exportCsv} className="ml-auto flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer">
            <Download className="w-3.5 h-3.5" />
            {tr('Export for Excel', 'Excel साठी निर्यात')}
          </button>
        )}
      </div>

      {error && <ErrorNote message={error} />}
      {report && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              { label: tr('Total donation received', 'एकूण मिळालेली देणगी'), value: rupees(report.total) },
              { label: tr('Average per donation', 'प्रति देणगी सरासरी'), value: rupees(report.average) },
              { label: tr('Number of donations', 'देणग्यांची संख्या'), value: report.count.toLocaleString('en-IN') },
            ].map((s) => (
              <div key={s.label} className={card}>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{s.label}</div>
                <div className="text-2xl font-extrabold font-mono tabular-nums mt-1 flex items-center gap-1">{s.value}</div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
            {splitTable(tr('Cause wise', 'कारणानुसार'), report.byCause, tr('Cause', 'कारण'))}
            {splitTable(tr('Instrument (mode) wise', 'पद्धतीनुसार'), report.byMode, tr('Mode', 'पद्धत'))}
            {splitTable(tr('Collection centre wise', 'केंद्रानुसार'), report.byCentre, tr('Centre', 'केंद्र'))}
          </div>
        </>
      )}
    </div>
  );
};

// ---------------------------------------------------------------- birthdays

const Birthdays: React.FC = () => {
  const { tr, language } = useLanguage();
  const mr = language === 'mr';
  const [from, setFrom] = useState(daysAgo(30));
  const [to, setTo] = useState(today());
  const [data, setData] = useState<DonorBirthdays | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (from && to && from <= to) api.getDonorBirthdays(today(), from, to).then(setData).catch((e: Error) => setError(e.message));
  }, [from, to]);

  if (error) return <ErrorNote message={error} />;
  if (!data) return <Loading label={tr('Loading birthdays…', 'वाढदिवस लोड होत आहेत…')} />;
  if (data.withDob === 0)
    return (
      <div className="p-6 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
        {tr(
          'No donor birth dates yet. Import CharityERP\'s donor report (it has a "Date of Birth" column) on the Import tab.',
          'अजून दात्यांच्या जन्मतारखा नाहीत. आयात टॅबवर CharityERP चा दाता अहवाल ("Date of Birth" स्तंभासह) आयात करा.',
        )}
      </div>
    );

  const column = (title: string, people: DonorBirthday[], extra?: React.ReactNode) => (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col min-h-0">
      <div className="p-4 border-b border-slate-100 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">{title}</h2>
          <span className="px-2 py-0.5 rounded-full bg-slate-800 text-white text-[10px] font-bold">{people.length}</span>
        </div>
        {extra}
      </div>
      <ul className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
        {people.map((p) => (
          <li key={`${p.key}-${p.birthday}`} className="px-4 py-2.5 text-xs">
            <div className="font-semibold text-[#023b77]">{p.name}</div>
            <div className="text-[11px] text-slate-500">
              {showDate(p.birthday, mr)} · {tr(`turns ${p.turns}`, `${p.turns} वर्षे`)}
              {p.mobile && <span className="font-mono"> · {p.mobile}</span>}
            </div>
          </li>
        ))}
        {people.length === 0 && <li className="px-4 py-6 text-center text-[11px] text-slate-400">{tr('None', 'कोणी नाही')}</li>}
      </ul>
    </div>
  );

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
      {column(
        tr('Birthdays in date range', 'कालावधीतील वाढदिवस'),
        data.range,
        <div className="space-y-2">
          <div className="flex gap-1.5">
            <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className={input} />
            <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className={input} />
          </div>
          {data.range.length > 0 && (
            <button
              onClick={() =>
                downloadCsv(`birthdays-${from}-to-${to}.csv`, [
                  ['Name', 'Birthday', 'Turns', 'Date of birth', 'Mobile', 'Email', 'City', 'Donations', 'Total given'],
                  ...data.range.map((p) => [p.name, p.birthday, p.turns, p.dob, p.mobile, p.email, p.city, p.donations, p.amount]),
                ])
              }
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 text-white text-[11px] font-semibold cursor-pointer"
            >
              <Download className="w-3 h-3" />
              {tr('Download', 'डाउनलोड')}
            </button>
          )}
        </div>,
      )}
      {column(tr("Today's birthdays", 'आजचे वाढदिवस'), data.today)}
      {column(tr('Next 7 days', 'पुढील ७ दिवस'), data.next7)}
      {column(tr('Next 30 days', 'पुढील ३० दिवस'), data.next30)}
    </div>
  );
};

// ---------------------------------------------------------------- duplicates

const Duplicates: React.FC<{ onMerged: () => void }> = ({ onMerged }) => {
  const { tr } = useLanguage();
  const [by, setBy] = useState('name');
  const [organisations, setOrganisations] = useState(false);
  const [groups, setGroups] = useState<DuplicateDonorGroup[] | null>(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [keep, setKeep] = useState<Record<string, string>>({}); // group match -> donor key to keep
  const [busy, setBusy] = useState('');

  const load = () => {
    setGroups(null);
    setError('');
    api
      .getDuplicateDonors(by, organisations)
      .then((g) => {
        setGroups(g);
        setKeep(Object.fromEntries(g.map((x) => [x.match, x.donors[0].key])));
      })
      .catch((e: Error) => setError(e.message));
  };
  useEffect(load, [by, organisations]);

  const merge = async (group: DuplicateDonorGroup) => {
    const kept = group.donors.find((d) => d.key === keep[group.match]) ?? group.donors[0];
    const others = group.donors.filter((d) => d.key !== kept.key);
    const message = tr(
      `Merge ${others.length} donor record(s) into "${kept.name}"? Their donations will move to this donor. This cannot be undone here.`,
      `${others.length} दाता नोंदी "${kept.name}" मध्ये एकत्र करायच्या? त्यांच्या देणग्या या दात्याकडे जातील. हे येथून परत करता येणार नाही.`,
    );
    if (!window.confirm(message)) return;
    setBusy(group.match);
    try {
      const result = await api.mergeDonors(kept.key, others.map((d) => d.key));
      setNote(tr(`Merged into ${kept.name}: ${result.donationsMoved} donations moved.`, `${kept.name} मध्ये एकत्र केले: ${result.donationsMoved} देणग्या हलवल्या.`));
      onMerged();
    } catch (e) {
      setError((e as Error).message);
      setBusy('');
    }
  };

  const fields = [
    { id: 'name', label: tr('Name', 'नाव') },
    { id: 'mobile', label: tr('Mobile', 'मोबाईल') },
    { id: 'email', label: tr('Email', 'ईमेल') },
    { id: 'pan', label: 'PAN' },
    { id: 'dob', label: tr('Date of birth', 'जन्मतारीख') },
    { id: 'aadhaar', label: tr('Aadhaar', 'आधार') },
  ];

  return (
    <div className="space-y-4">
      <div className={`${card} flex flex-wrap items-center gap-3 text-xs`}>
        <span className="font-semibold text-slate-600">{tr('Find donors with the same', 'यांच्यावरून सारखे दाते शोधा')}</span>
        <div className="flex flex-wrap gap-1.5">
          {fields.map((f) => (
            <button
              key={f.id}
              onClick={() => setBy(f.id)}
              className={`px-2.5 py-1.5 rounded-lg border cursor-pointer ${by === f.id ? 'bg-slate-800 border-slate-800 text-white' : 'border-slate-200 text-slate-700 hover:bg-slate-100'}`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3 ml-auto">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input type="radio" checked={!organisations} onChange={() => setOrganisations(false)} />
            {tr('Individuals', 'व्यक्ती')}
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input type="radio" checked={organisations} onChange={() => setOrganisations(true)} />
            {tr('Organisations', 'संस्था')}
          </label>
        </div>
      </div>

      {note && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800">{note}</div>}
      {error && <ErrorNote message={error} />}
      {!groups && !error && <Loading label={tr('Looking for duplicates…', 'सारख्या नोंदी शोधत आहे…')} />}
      {groups && groups.length === 0 && (
        <div className="p-6 text-center text-xs text-slate-500 bg-white border border-slate-200 rounded-xl">
          {tr('No duplicate donors found for this field.', 'या माहितीवरून सारखे दाते सापडले नाहीत.')}
        </div>
      )}
      {groups && groups.length > 0 && (
        <p className="text-[11px] text-slate-500">
          {tr(
            `${groups.length} groups. Choose the record to keep in each group, then merge: the others' donations move to it.`,
            `${groups.length} गट. प्रत्येक गटात ठेवायची नोंद निवडा, मग एकत्र करा: इतरांच्या देणग्या तिच्याकडे जातील.`,
          )}
        </p>
      )}
      {groups?.map((group) => (
        <div key={group.match} className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-slate-800">
              {fields.find((f) => f.id === by)?.label}: <span className="font-mono">{group.match}</span>
            </span>
            <button
              onClick={() => merge(group)}
              disabled={busy === group.match}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#023b77] hover:bg-[#023b77]/90 text-white font-semibold cursor-pointer disabled:opacity-60"
            >
              {busy === group.match ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <GitMerge className="w-3.5 h-3.5" />}
              {tr('Merge', 'एकत्र करा')}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-slate-800 text-left">
              <thead className="text-[10px] uppercase text-slate-500 font-bold">
                <tr>
                  <th className="py-2 px-4">{tr('Keep', 'ठेवा')}</th>
                  <th className="py-2 px-4">{tr('Name', 'नाव')}</th>
                  <th className="py-2 px-4">{tr('Donor ID', 'दाता आयडी')}</th>
                  <th className="py-2 px-4">{tr('Mobile', 'मोबाईल')}</th>
                  <th className="py-2 px-4">PAN</th>
                  <th className="py-2 px-4">{tr('Date of birth', 'जन्मतारीख')}</th>
                  <th className="py-2 px-4">{tr('City', 'शहर')}</th>
                  <th className="py-2 px-4 text-right">{tr('Donations', 'देणग्या')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {group.donors.map((d) => (
                  <tr key={d.key} className={keep[group.match] === d.key ? 'bg-[#039583]/5' : ''}>
                    <td className="py-2 px-4">
                      <input type="radio" name={`keep-${group.match}`} checked={keep[group.match] === d.key} onChange={() => setKeep({ ...keep, [group.match]: d.key })} />
                    </td>
                    <td className="py-2 px-4 font-semibold">{d.name}</td>
                    <td className="py-2 px-4 font-mono">{d.donorId || '—'}</td>
                    <td className="py-2 px-4 font-mono">{d.mobile || '—'}</td>
                    <td className="py-2 px-4 font-mono">{d.pan || '—'}</td>
                    <td className="py-2 px-4 font-mono">{d.dob || '—'}</td>
                    <td className="py-2 px-4">{d.city || '—'}</td>
                    <td className="py-2 px-4 text-right font-mono">
                      {d.donations} · {rupees(d.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
};

// ---------------------------------------------------------------- import

const ImportPanel: React.FC = () => {
  const { tr } = useLanguage();
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<DonationImportResult[]>([]);

  const upload = async () => {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const result = await api.importDonations(file);
      setResults([result, ...results]);
      setFile(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className={`${card} space-y-4 text-xs`}>
        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <FileUp className="w-4 h-4 text-[#039583]" />
          {tr('Import a CharityERP export', 'CharityERP मधील फाइल आयात करा')}
        </h2>
        <label className="block p-6 border-2 border-dashed border-slate-300 rounded-xl text-center cursor-pointer hover:border-[#039583] hover:bg-slate-50">
          <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <IndianRupee className="w-6 h-6 text-slate-300 mx-auto mb-2" />
          <span className="font-semibold text-slate-700">{file ? file.name : tr('Choose an Excel or CSV file', 'Excel किंवा CSV फाइल निवडा')}</span>
          <span className="block text-[11px] text-slate-400 mt-1">.xlsx · .csv · .xls {tr('(up to 4 MB)', '(४ MB पर्यंत)')}</span>
        </label>
        <button onClick={upload} disabled={!file || busy} className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg font-semibold cursor-pointer disabled:opacity-50">
          {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          {tr('Import', 'आयात करा')}
        </button>
        {error && <ErrorNote message={error} />}
        {results.map((r, i) => (
          <div key={i} className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-1">
            <div className="font-bold">{r.file}</div>
            <div>
              {tr(
                `Donations: ${r.donationsAdded} new, ${r.donationsUpdated} updated · Donors: ${r.donorsAdded} new, ${r.donorsUpdated} updated`,
                `देणग्या: ${r.donationsAdded} नवीन, ${r.donationsUpdated} अद्ययावत · दाते: ${r.donorsAdded} नवीन, ${r.donorsUpdated} अद्ययावत`,
              )}
              {r.rowsSkipped > 0 && tr(` · ${r.rowsSkipped} rows skipped (no donor, date or amount)`, ` · ${r.rowsSkipped} ओळी वगळल्या`)}
            </div>
            {!r.hasDonationDates && (
              <div className="text-amber-800">
                {tr(
                  'This file has no donation dates, so only donor details were saved. For the figures, also import a donation list that has a Date column.',
                  'या फाइलमध्ये देणगीच्या तारखा नाहीत, म्हणून फक्त दात्यांची माहिती जतन झाली. आकडेवारीसाठी तारखेसह देणग्यांची यादीही आयात करा.',
                )}
              </div>
            )}
            {r.ignoredColumns.length > 0 && (
              <div className="text-[11px] text-emerald-800/80">
                {tr('Columns not used: ', 'न वापरलेले स्तंभ: ')}
                {r.ignoredColumns.join(', ')}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className={`${card} space-y-3 text-xs text-slate-700`}>
        <h2 className="text-sm font-bold text-slate-900">{tr('Which files to export from CharityERP', 'CharityERP मधून कोणत्या फाइल काढायच्या')}</h2>
        <ol className="list-decimal pl-4 space-y-2">
          <li>
            <span className="font-semibold">{tr('Donation list (for the figures and reports)', 'देणग्यांची यादी (आकडेवारी व अहवालासाठी)')}</span>
            {tr(
              ': Search Donation → choose the period → export / download the results. It needs Date and Amount columns; Mode, Cause, DCC, Number and Bank are used when present.',
              ': Search Donation → कालावधी निवडा → निकाल डाउनलोड करा. त्यात Date आणि Amount स्तंभ हवेत; Mode, Cause, DCC, Number, Bank असल्यास वापरले जातात.',
            )}
          </li>
          <li>
            <span className="font-semibold">{tr('Donor report (for birthdays and duplicates)', 'दाता अहवाल (वाढदिवस व सारख्या नोंदींसाठी)')}</span>
            {tr(
              ': MIS & Reports → Donor Report or Downloads → "Donor Wise Donation Report". Name, Donor ID, Mobile, Email, PAN, Date of Birth and Address are saved.',
              ': MIS & Reports → Donor Report किंवा Downloads → "Donor Wise Donation Report". नाव, दाता आयडी, मोबाईल, ईमेल, PAN, जन्मतारीख, पत्ता जतन होतात.',
            )}
          </li>
        </ol>
        <ul className="list-disc pl-4 space-y-1.5 text-slate-600">
          <li>{tr('Importing the same file again updates the rows; it does not add them twice.', 'तीच फाइल पुन्हा आयात केल्यास नोंदी अद्ययावत होतात, दुप्पट होत नाहीत.')}</li>
          <li>
            {tr(
              'Old binary .xls files must first be saved as .xlsx or CSV in Excel (File → Save As).',
              'जुन्या .xls फाइल आधी Excel मध्ये .xlsx किंवा CSV म्हणून जतन करा (File → Save As).',
            )}
          </li>
          <li>{tr('Large exports: import a few months at a time (each file up to 4 MB).', 'मोठ्या फाइल: काही महिन्यांची माहिती एका वेळी आयात करा (प्रत्येक फाइल ४ MB पर्यंत).')}</li>
          <li>{tr('Receipts issued in PHP Office are counted automatically.', 'पीएचपी ऑफिसमध्ये दिलेल्या पावत्या आपोआप मोजल्या जातात.')}</li>
        </ul>
      </div>
    </div>
  );
};
