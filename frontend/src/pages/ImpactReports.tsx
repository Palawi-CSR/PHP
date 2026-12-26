import React, { useEffect, useState } from 'react';
import { AlertTriangle, BarChart3, Check, ChevronDown, ChevronRight, Copy, Download, Loader2, Plus, Printer } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { api } from '../services/api';
import { ImpactReport, LibraryDocument } from '../types';
import { printDocument } from '../data/orgProfile';
import { ImpactReportBuilder } from '../components/ImpactReportBuilder';

const inr = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/** Funder impact reports: outputs, activities and beneficiary stories, with figures ready to reuse in proposals. */
export const ImpactReports: React.FC = () => {
  const { tr } = useLanguage();
  const [reports, setReports] = useState<ImpactReport[]>([]);
  const [sources, setSources] = useState<LibraryDocument[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [showAllActivities, setShowAllActivities] = useState(false);
  const [openStory, setOpenStory] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState('');
  const [building, setBuilding] = useState(false);

  useEffect(() => {
    Promise.all([api.getImpactReports(), api.getDocuments('proposals').catch(() => [] as LibraryDocument[])])
      .then(([list, docs]) => {
        setReports(list);
        setSources(docs.filter((d) => d.category === 'impact'));
        if (list.length) setSelectedId(list[0].id);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const report = reports.find((r) => r.id === selectedId);

  const copyOutputs = () => {
    if (!report) return;
    const lines = [
      `${report.title} (${report.funder}), ${report.periodLabel}`,
      ...report.highlights.map((h) => `• ${h}`),
      ...report.outputs.map((o) => `• ${o.value ? `${o.value} ${o.label}` : o.label}`),
    ];
    navigator.clipboard.writeText(lines.join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const downloadSource = async (doc: LibraryDocument) => {
    setDownloading(doc.id);
    try {
      const blob = await api.fetchDocumentFile(doc);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } finally {
      setDownloading('');
    }
  };

  return (
    <div className="p-3 sm:p-6 space-y-4 sm:space-y-6 bg-slate-50 text-slate-900 min-h-[calc(100vh-61px)] font-sans">
      <div className="border-b border-slate-200 pb-5 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
        <div className="text-xs font-semibold text-[#039583] flex items-center gap-1.5">
          <BarChart3 className="w-3.5 h-3.5" />
          <span>{tr('Reports sent to grant partners', 'अनुदान भागीदारांना पाठवलेले अहवाल')}</span>
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 mt-0.5">{tr('Impact Reports', 'परिणाम अहवाल')}</h1>
        <p className="text-xs text-slate-500 mt-1">
          {tr(
            'Activities, measurable outputs and beneficiary stories from funder reports. Copy the figures into proposals and appeals.',
            'निधीदात्यांच्या अहवालांतील उपक्रम, मोजता येणारे परिणाम व लाभार्थी कथा. आकडे प्रस्ताव व आवाहनांमध्ये कॉपी करा.',
          )}
        </p>
        </div>
        {!building && (
          <button
            onClick={() => setBuilding(true)}
            className="self-start sm:self-auto px-4 py-2 text-xs bg-[#039583] hover:bg-[#039583]/90 text-white font-bold flex items-center gap-1.5 shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            {tr('Create report', 'अहवाल तयार करा')}
          </button>
        )}
      </div>

      {building && (
        <ImpactReportBuilder
          onCancel={() => setBuilding(false)}
          onSaved={(saved) => {
            setReports((list) => [saved, ...list]);
            setSelectedId(saved.id);
            setOpenStory(null);
            setShowAllActivities(false);
            setBuilding(false);
          }}
        />
      )}

      {loading && (
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin" /> {tr('Loading…', 'लोड होत आहे…')}
        </div>
      )}
      {error && <p className="text-xs text-rose-700">{error}</p>}

      {!loading && !building && reports.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          {/* Report list */}
          <div className="lg:col-span-3 space-y-2">
            {reports.map((r) => (
              <button
                key={r.id}
                onClick={() => {
                  setSelectedId(r.id);
                  setOpenStory(null);
                  setShowAllActivities(false);
                }}
                className={`w-full text-left p-3 border transition-colors ${
                  r.id === selectedId ? 'bg-white border-[#039583] shadow-xs' : 'bg-white/60 border-slate-200 hover:border-[#039583]/50'
                }`}
              >
                <div className="text-[10px] font-bold text-[#039583] uppercase">
                  {r.funder} · {r.reportType}
                </div>
                <div className="font-bold text-slate-900">{tr(`FY ${r.financialYear}`, `आ.व. ${r.financialYear}`)}</div>
                <div className="text-slate-500">{r.periodLabel}</div>
                {r.amountDisbursed != null && <div className="font-mono font-bold text-[#023b77] mt-1">{inr(r.amountDisbursed)}</div>}
              </button>
            ))}
          </div>

          {/* Report detail */}
          {report && (
            <div className="lg:col-span-9 space-y-4">
              <div className="flex flex-wrap gap-2 justify-end">
                <button
                  onClick={copyOutputs}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center gap-1.5"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? tr('Copied!', 'कॉपी झाले!') : tr('Copy outputs for a proposal', 'प्रस्तावासाठी परिणाम कॉपी करा')}
                </button>
                <button
                  onClick={() => printDocument(`${report.title} ${report.financialYear}`)}
                  className="px-3 py-1.5 bg-[#039583] hover:bg-[#039583]/90 text-white font-bold flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  {tr('Print / PDF', 'प्रिंट / PDF')}
                </button>
              </div>

              {report.notes.length > 0 && (
                <div className="p-3 bg-amber-50 border border-amber-200 text-amber-900 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {tr('Check before reusing', 'वापरण्यापूर्वी तपासा')}
                  </div>
                  <ul className="list-disc pl-5 space-y-0.5">
                    {report.notes.map((n, i) => (
                      <li key={i}>{n}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="print-area bg-white border border-slate-200 p-5 shadow-xs space-y-5">
                <div>
                  <div className="text-[10px] font-bold text-[#039583] uppercase">
                    {report.funder} · {report.reportType} · {report.periodLabel}
                  </div>
                  <h2 className="text-lg font-extrabold text-slate-900">{report.title}</h2>
                  <p className="text-slate-600 mt-1">
                    <b>{tr('Campaign', 'मोहीम')}:</b> {report.campaign}
                  </p>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {report.amountDisbursed != null && (
                      <span className="px-2.5 py-1 bg-[#023b77]/10 text-[#023b77] font-bold">
                        {tr('Disbursed', 'वितरित')}: {inr(report.amountDisbursed)}
                      </span>
                    )}
                    <span className="px-2.5 py-1 bg-[#039583]/10 text-[#039583] font-bold">
                      {report.childrenSupported} {tr('children supported', 'मुलांना मदत')}
                    </span>
                  </div>
                </div>

                {report.highlights.length > 0 && (
                  <div>
                    <h3 className="font-bold text-slate-900 mb-1.5">{tr('Key Achievements', 'प्रमुख यश')}</h3>
                    <ul className="list-disc pl-5 space-y-0.5">
                      {report.highlights.map((h, i) => (
                        <li key={i}>{h}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div>
                  <h3 className="font-bold text-slate-900 mb-2">{tr('Key Outputs', 'प्रमुख परिणाम')}</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                    {report.outputs.map((o, i) => (
                      <div key={i} className="p-3 border border-slate-100 bg-slate-50">
                        {o.value && <div className="text-lg font-extrabold text-[#023b77] font-mono">{o.value}</div>}
                        <div className="text-slate-700">{o.label}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="font-bold text-slate-900 mb-1.5">
                    {tr('Activities', 'उपक्रम')} ({report.activities.length})
                  </h3>
                  <ol className="list-decimal pl-5 space-y-1.5">
                    {(showAllActivities ? report.activities : report.activities.slice(0, 6)).map((a, i) => (
                      <li key={i}>
                        <b>{a.title}</b>
                        {a.text && a.text !== a.title && <div className="text-slate-600">{a.text}</div>}
                      </li>
                    ))}
                  </ol>
                  {report.activities.length > 6 && (
                    <button onClick={() => setShowAllActivities((v) => !v)} className="mt-1.5 text-[#039583] font-bold hover:underline">
                      {showAllActivities
                        ? tr('Show fewer', 'कमी दाखवा')
                        : tr(`Show all ${report.activities.length} activities`, `सर्व ${report.activities.length} उपक्रम दाखवा`)}
                    </button>
                  )}
                </div>

                {report.summary && (
                  <div>
                    <h3 className="font-bold text-slate-900 mb-1.5">{tr('Overall Impact', 'एकूण परिणाम')}</h3>
                    <p className="text-slate-700 text-justify">{report.summary}</p>
                  </div>
                )}

                <div>
                  <h3 className="font-bold text-slate-900 mb-1.5">{tr('Beneficiary Stories', 'लाभार्थी कथा')}</h3>
                  <div className="space-y-1.5">
                    {report.stories.map((s, i) => (
                      <div key={i} className="border border-slate-100">
                        <button
                          onClick={() => setOpenStory(openStory === i ? null : i)}
                          className="w-full p-3 flex items-center justify-between text-left font-bold"
                        >
                          <span>
                            {s.title}
                            {s.nameChanged === true && <span className="ml-2 text-[10px] font-normal text-slate-500">({tr('name changed', 'नाव बदलले')})</span>}
                            {s.nameChanged == null && (
                              <span className="ml-2 text-[10px] font-normal text-amber-700">({tr('check if the name was changed', 'नाव बदलले आहे का ते तपासा')})</span>
                            )}
                          </span>
                          {openStory === i ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        </button>
                        {openStory === i && (
                          <div className="px-3 pb-3 space-y-1.5 text-slate-700 text-justify">
                            {s.paragraphs.map((p, j) => (
                              <p key={j}>{p}</p>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {sources.length > 0 && (
                <div className="bg-white border border-slate-200 p-4 shadow-xs">
                  <h3 className="font-bold text-slate-900 mb-2">{tr('Original documents', 'मूळ दस्तऐवज')}</h3>
                  <div className="flex flex-wrap gap-2">
                    {sources
                      .filter((d) => report.sourceFiles.includes(d.fileName))
                      .map((d) => (
                        <button
                          key={d.id}
                          onClick={() => downloadSource(d)}
                          className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 font-semibold flex items-center gap-1.5"
                        >
                          {downloading === d.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                          {d.fileName}
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
