import React, { useEffect, useState } from 'react';
import { AlertTriangle, Loader2, Search } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { api } from '../services/api';
import { RegisterEntries, RegisterTable } from '../types';

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });

const cellText = (value: string | number | null | undefined, type?: string) => {
  if (value === null || value === undefined || value === '') return '—';
  if (type === 'amount' && typeof value === 'number') return inr.format(value);
  return String(value);
};

/** Words the transcriber could not read are marked "[?]"; highlight them so they get checked against the scan. */
const Cell: React.FC<{ text: string }> = ({ text }) => {
  if (!text.includes('[?]')) return <>{text}</>;
  const parts = text.split('[?]');
  return (
    <>
      {parts.map((part, i) => (
        <React.Fragment key={i}>
          {part}
          {i < parts.length - 1 && <mark className="bg-amber-100 text-amber-800 px-0.5">[?]</mark>}
        </React.Fragment>
      ))}
    </>
  );
};

const EntriesTable: React.FC<{ table: RegisterTable; query: string }> = ({ table, query }) => {
  const { tr, language } = useLanguage();
  const rows = query
    ? table.rows.filter((row) => Object.values(row).some((v) => v !== null && String(v).toLowerCase().includes(query)))
    : table.rows;
  const heading = language === 'mr' ? table.titleMr ?? table.title : table.title ?? table.titleMr;
  return (
    <div className="space-y-1.5">
      {(heading || table.note) && (
        <div>
          {heading && <h4 className="text-[11px] font-bold text-slate-800">{heading}</h4>}
          {table.note && <p className="text-[11px] text-slate-500">{table.note}</p>}
        </div>
      )}
      <div className="overflow-x-auto border border-slate-200 max-h-[28rem]">
        <table className="w-full text-left text-[11px] text-slate-800">
          <thead className="bg-slate-100 text-slate-700 font-bold sticky top-0">
            <tr>
              {table.columns.map((c) => (
                <th key={c.key} className="py-2 px-2.5 whitespace-nowrap">
                  {language === 'mr' ? c.mr : c.en}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row, i) => (
              <tr key={i} className="hover:bg-slate-50 align-top">
                {table.columns.map((c) => (
                  <td key={c.key} className={`py-1.5 px-2.5 ${c.type === 'amount' ? 'font-mono whitespace-nowrap text-right' : ''}`}>
                    <Cell text={cellText(row[c.key], c.type)} />
                  </td>
                ))}
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={table.columns.length} className="py-3 px-2.5 text-center text-slate-500">
                  {tr('No entries match.', 'जुळणाऱ्या नोंदी नाहीत.')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="text-[10px] text-slate-400">
        {tr(`${rows.length} of ${table.rows.length} entries`, `${table.rows.length} पैकी ${rows.length} नोंदी`)}
      </div>
    </div>
  );
};

/** Searchable tables of the typed-in entries of one scanned register. */
export const RegisterEntriesViewer: React.FC<{ docId: string }> = ({ docId }) => {
  const { tr } = useLanguage();
  const [entries, setEntries] = useState<RegisterEntries | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let cancelled = false;
    api
      .getDocumentEntries(docId)
      .then((e) => !cancelled && setEntries(e))
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [docId]);

  if (error) {
    return (
      <div className="p-3 bg-rose-50 border border-rose-200 text-[11px] text-rose-800 flex items-center gap-2">
        <AlertTriangle className="w-4 h-4 shrink-0" />
        {error}
      </div>
    );
  }
  if (!entries) {
    return (
      <div className="p-3 flex items-center gap-2 text-[11px] text-slate-500">
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
        {tr('Loading entries…', 'नोंदी लोड होत आहेत…')}
      </div>
    );
  }
  const query = search.trim().toLowerCase();
  return (
    <div className="space-y-3 p-3 bg-slate-50 border border-slate-200">
      {entries.note && <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 p-2">{entries.note}</p>}
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={tr('Search these entries…', 'या नोंदींमध्ये शोधा…')}
          className="w-full bg-white border border-slate-200 pl-8 pr-3 py-1.5 text-[11px] text-slate-800 focus:outline-none focus:border-[#039583]"
        />
      </div>
      {entries.tables.map((table, i) => (
        <EntriesTable key={i} table={table} query={query} />
      ))}
    </div>
  );
};
