import React, { useEffect, useMemo, useState } from 'react';
import { Download, ExternalLink, FileText, FileSpreadsheet, Presentation, Search, Loader2, AlertTriangle, ShieldCheck, Table2 } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { api } from '../services/api';
import { DocumentSection, LibraryDocument } from '../types';
import { RegisterEntriesViewer } from './RegisterEntriesViewer';

/** Category names per section, in display order. */
const CATEGORY_LABELS: Record<string, { en: string; mr: string }> = {
  // Legal certificates
  registration: { en: 'Trust Registration', mr: 'संस्था नोंदणी' },
  tax: { en: 'Income Tax: 12A, 80G, PAN & TAN', mr: 'आयकर: १२ए, ८०जी, पॅन व टॅन' },
  csr: { en: 'CSR Registration', mr: 'सीएसआर नोंदणी' },
  quality: { en: 'Quality Certification', mr: 'गुणवत्ता प्रमाणपत्र' },
  governance: { en: 'Governance', mr: 'व्यवस्थापन' },
  // Proposals
  covering: { en: 'Covering, Appeal & Request Letters', mr: 'विनंती, आवाहन व कव्हरिंग पत्रे' },
  proposal: { en: 'CSR & Grant Proposals', mr: 'सीएसआर व अनुदान प्रस्ताव' },
  profile: { en: 'Organisation Profile & Project Details', mr: 'संस्था परिचय व प्रकल्प तपशील' },
  requirements: { en: 'Requirement Lists, Quotations & Budgets', mr: 'गरजांच्या याद्या, कोटेशन व अंदाजपत्रक' },
  utilisation: { en: 'Utilisation Certificates & Fund Letters', mr: 'निधी वापर प्रमाणपत्रे' },
  thank_you: { en: 'Thank-You Letters', mr: 'आभार पत्रे' },
  mou: { en: 'MOUs & Agreements', mr: 'सामंजस्य करार' },
  declaration: { en: 'Declarations', mr: 'घोषणापत्रे' },
  presentation: { en: 'Presentations', mr: 'सादरीकरणे' },
  stories: { en: 'Stories & Media', mr: 'कथा व माध्यमे' },
  impact: { en: 'Impact Reports', mr: 'परिणाम अहवाल' },
  other: { en: 'Other', mr: 'इतर' },
};

const formatSize = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

const FormatIcon: React.FC<{ format: string }> = ({ format }) => {
  const cls = 'w-4 h-4';
  if (format === 'PPTX') return <Presentation className={`${cls} text-orange-600`} />;
  if (format === 'XLSX') return <FileSpreadsheet className={`${cls} text-emerald-600`} />;
  if (format === 'PDF') return <FileText className={`${cls} text-rose-600`} />;
  return <FileText className={`${cls} text-blue-600`} />;
};

interface DocumentLibraryProps {
  sections: { section: DocumentSection; title: { en: string; mr: string }; note?: { en: string; mr: string } }[];
  /** Categories shown elsewhere (e.g. in their own tab) and left out of this list. */
  excludeCategories?: string[];
}

export const DocumentLibrary: React.FC<DocumentLibraryProps> = ({ sections, excludeCategories = [] }) => {
  const { tr, language } = useLanguage();
  const [docs, setDocs] = useState<LibraryDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  // Download progress per document id (0..1), and per-document errors.
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [fileErrors, setFileErrors] = useState<Record<string, string>>({});
  // Register whose typed-in entries are shown.
  const [openEntries, setOpenEntries] = useState<string | null>(null);

  const sectionKey = sections.map((s) => s.section).join(',');
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    Promise.all(sections.map((s) => api.getDocuments(s.section)))
      .then((lists) => !cancelled && setDocs(lists.flat().filter((d) => !excludeCategories.includes(d.category))))
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionKey, excludeCategories.join(',')]);

  const label = (cat: string) => {
    const l = CATEGORY_LABELS[cat] ?? CATEGORY_LABELS.other;
    return language === 'mr' ? l.mr : l.en;
  };
  const title = (d: LibraryDocument) => (language === 'mr' && d.titleMr ? d.titleMr : d.title);

  const categories = useMemo(() => Array.from(new Set(docs.map((d) => d.category))), [docs]);
  const query = search.trim().toLowerCase();
  const visible = docs.filter(
    (d) =>
      (category === 'all' || d.category === category) &&
      (!query ||
        [d.title, d.titleMr, d.fileName, d.number, d.period, d.note, label(d.category)].some((v) => v?.toLowerCase().includes(query))),
  );

  const openOrDownload = async (doc: LibraryDocument, mode: 'open' | 'download') => {
    // Open the tab now, while the click still counts as a user action (pop-up blockers).
    const viewer = mode === 'open' ? window.open('', '_blank') : null;
    setFileErrors(({ [doc.id]: _, ...rest }) => rest);
    setProgress((p) => ({ ...p, [doc.id]: 0 }));
    try {
      const blob = await api.fetchDocumentFile(doc, (f) => setProgress((p) => ({ ...p, [doc.id]: f })));
      const url = URL.createObjectURL(blob);
      if (viewer) {
        viewer.location.href = url;
      } else {
        const a = document.createElement('a');
        a.href = url;
        a.download = doc.fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
      // Keep the URL alive long enough for the viewer tab to load it.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      viewer?.close();
      setFileErrors((errs) => ({ ...errs, [doc.id]: (e as Error).message }));
    } finally {
      setProgress(({ [doc.id]: _, ...rest }) => rest);
    }
  };

  if (loading) {
    return (
      <div className="p-10 flex items-center justify-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin" />
        {tr('Loading documents…', 'दस्तऐवज लोड होत आहेत…')}
      </div>
    );
  }
  if (error) {
    return (
      <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
        <AlertTriangle className="w-4 h-4 shrink-0" />
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-4 text-xs">
      {/* Search & category filter */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr('Search by name, company, number or period…', 'नाव, कंपनी, क्रमांक किंवा कालावधीने शोधा…')}
            className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-3 py-2 text-slate-800 focus:outline-none focus:border-[#039583]"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {['all', ...categories].map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={`px-2.5 py-1 rounded-full border font-semibold transition-colors ${
                category === c ? 'bg-[#039583] border-[#039583] text-white' : 'bg-white border-slate-200 text-slate-600 hover:border-[#039583]'
              }`}
            >
              {c === 'all' ? tr('All', 'सर्व') : label(c)} ({c === 'all' ? docs.length : docs.filter((d) => d.category === c).length})
            </button>
          ))}
        </div>
      </div>

      {docs.length === 0 && (
        <div className="p-6 bg-amber-50 border border-amber-200 rounded-xl text-amber-900">
          {tr(
            'No documents imported yet. Run backend/scripts/import_documents.py to add them.',
            'अजून दस्तऐवज आयात केलेले नाहीत. ते जोडण्यासाठी backend/scripts/import_documents.py चालवा.',
          )}
        </div>
      )}

      {sections.map(({ section, title: sectionTitle, note }) => {
        const inSection = visible.filter((d) => d.section === section);
        if (inSection.length === 0) return null;
        const cats = Array.from(new Set(inSection.map((d) => d.category)));
        return (
          <div key={section} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">{language === 'mr' ? sectionTitle.mr : sectionTitle.en}</h2>
              {note && <p className="text-[11px] text-slate-500 mt-0.5">{language === 'mr' ? note.mr : note.en}</p>}
            </div>
            {cats.map((cat) => (
              <div key={cat} className="space-y-1.5">
                <h3 className="text-[11px] font-bold text-[#023b77] uppercase tracking-wide">{label(cat)}</h3>
                <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl">
                  {inSection
                    .filter((d) => d.category === cat)
                    .map((d) => {
                      const busy = d.id in progress;
                      const details = [
                        d.number && `${tr('No.', 'क्र.')} ${d.number}`,
                        d.issuedOn && `${tr('Issued', 'दिनांक')} ${d.issuedOn}`,
                        d.validUntil && `${tr('Valid until', 'वैधता')} ${d.validUntil}`,
                        d.period,
                      ].filter(Boolean);
                      return (
                        <div key={d.id} className="p-3 space-y-2">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
                          <div className="flex items-start gap-2.5 flex-1 min-w-0">
                            <div className="p-1.5 bg-slate-50 rounded-lg border border-slate-100 shrink-0">
                              <FormatIcon format={d.format} />
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                                <span className="truncate">{title(d)}</span>
                                {d.restricted && <ShieldCheck className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
                              </div>
                              {details.length > 0 && <div className="text-[11px] text-slate-600">{details.join(' · ')}</div>}
                              {d.authority && <div className="text-[11px] text-slate-500">{d.authority}</div>}
                              {d.note && <div className="text-[11px] text-amber-700">{d.note}</div>}
                              <div className="text-[10px] text-slate-400 truncate">
                                {d.hasFile
                                  ? `${d.format} · ${formatSize(d.size)} · ${d.fileName}`
                                  : tr('Typed register (no scan)', 'नोंदवलेले रजिस्टर (स्कॅन नाही)')}
                              </div>
                              {fileErrors[d.id] && <div className="text-[11px] text-rose-600 mt-0.5">{fileErrors[d.id]}</div>}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {busy ? (
                              <span className="px-3 py-1.5 bg-slate-100 text-slate-600 font-bold rounded-lg flex items-center gap-1.5">
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                {Math.round((progress[d.id] ?? 0) * 100)}%
                              </span>
                            ) : (
                              <>
                                {d.entryCount > 0 && (
                                  <button
                                    onClick={() => setOpenEntries(openEntries === d.id ? null : d.id)}
                                    className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold rounded-lg flex items-center gap-1.5"
                                  >
                                    <Table2 className="w-3.5 h-3.5" />
                                    {openEntries === d.id
                                      ? tr('Hide entries', 'नोंदी लपवा')
                                      : tr(`${d.entryCount} entries`, `${d.entryCount} नोंदी`)}
                                  </button>
                                )}
                                {d.hasFile && d.format === 'PDF' && (
                                  <button
                                    onClick={() => openOrDownload(d, 'open')}
                                    className="px-3 py-1.5 bg-[#039583] hover:bg-[#039583]/90 text-white font-bold rounded-lg flex items-center gap-1.5"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                    {tr('Open', 'उघडा')}
                                  </button>
                                )}
                                {d.hasFile && (
                                  <button
                                    onClick={() => openOrDownload(d, 'download')}
                                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg flex items-center gap-1.5"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                    {tr('Download', 'डाउनलोड')}
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                        {openEntries === d.id && <RegisterEntriesViewer docId={d.id} />}
                        </div>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>
        );
      })}

      {docs.length > 0 && visible.length === 0 && (
        <p className="text-center text-slate-500 py-6">{tr('No documents match your search.', 'शोधाशी जुळणारे दस्तऐवज नाहीत.')}</p>
      )}
    </div>
  );
};
