import React, { useState } from 'react';
import { AlertTriangle, Loader2, Plus, RefreshCw, Save, Trash2, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { api } from '../services/api';
import { ImpactFigure, ImpactFigureSource, ImpactReport, ImpactReportInput } from '../types';

/** Financial year (April–March) that contains today, as ISO dates. */
const currentFy = () => {
  const now = new Date();
  const startYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return startYear;
};

const PERIODS = (fyStart: number) => [
  { id: 'h1', en: `Apr–Sep ${fyStart}`, mr: `एप्रिल–सप्टेंबर ${fyStart}`, start: `${fyStart}-04-01`, end: `${fyStart}-09-30`, type: 'Half-yearly' },
  { id: 'h2', en: `Oct ${fyStart}–Mar ${fyStart + 1}`, mr: `ऑक्टोबर ${fyStart}–मार्च ${fyStart + 1}`, start: `${fyStart}-10-01`, end: `${fyStart + 1}-03-31`, type: 'Half-yearly' },
  { id: 'fy', en: `FY ${fyStart}-${String(fyStart + 1).slice(2)}`, mr: `आ.व. ${fyStart}-${String(fyStart + 1).slice(2)}`, start: `${fyStart}-04-01`, end: `${fyStart + 1}-03-31`, type: 'Annual' },
];

const showValue = (f: ImpactFigure) => {
  if (f.value == null) return '';
  const n = f.value.toLocaleString('en-IN');
  return f.unit === '₹' ? `₹${n}` : `${n}${f.unit}`;
};

const input = 'w-full px-2.5 py-1.5 border border-slate-300 bg-white focus:outline-none focus:border-[#039583]';
const label = 'block text-slate-700 font-bold mb-1';

interface Props {
  onSaved: (report: ImpactReport) => void;
  onCancel: () => void;
}

/**
 * Builds an impact report in the template's layout: pick a period, pull the school, medical and
 * gate register figures for it, choose which go into Key Outputs, then write the rest.
 */
export const ImpactReportBuilder: React.FC<Props> = ({ onSaved, onCancel }) => {
  const { tr, language } = useLanguage();
  const fyStart = currentFy();
  const periods = PERIODS(fyStart);

  const [funder, setFunder] = useState('');
  const [title, setTitle] = useState('');
  const [reportType, setReportType] = useState('Half-yearly');
  const [campaign, setCampaign] = useState('');
  const [start, setStart] = useState(periods[0].start);
  const [end, setEnd] = useState(periods[0].end);
  const [amount, setAmount] = useState('');
  const [children, setChildren] = useState('');
  const [reportLang, setReportLang] = useState<'en' | 'mr'>(language === 'mr' ? 'mr' : 'en');

  const [sources, setSources] = useState<ImpactFigureSource[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [loadingFigures, setLoadingFigures] = useState(false);

  const [summary, setSummary] = useState('');
  const [highlights, setHighlights] = useState('');
  const [activities, setActivities] = useState('');
  const [stories, setStories] = useState<{ title: string; text: string; nameChanged: boolean }[]>([]);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const L = (en: string, mr: string) => (reportLang === 'mr' ? mr : en);
  const figureId = (sourceId: string, key: string) => `${sourceId}:${key}`;

  const loadFigures = async () => {
    setError('');
    if (!start || !end || end < start) {
      setError(tr('Choose a period that ends after it starts.', 'सुरुवातीनंतर संपणारा कालावधी निवडा.'));
      return;
    }
    setLoadingFigures(true);
    try {
      const result = await api.getImpactFigures(start, end);
      setSources(result.sources);
      // Tick every figure that has something to report.
      setPicked(
        new Set(result.sources.flatMap((s) => s.figures.filter((f) => f.value).map((f) => figureId(s.id, f.key)))),
      );
      const enrolled = result.sources.find((s) => s.id === 'school')?.figures.find((f) => f.key === 'students_enrolled');
      if (enrolled?.value && !children) setChildren(String(enrolled.value));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoadingFigures(false);
    }
  };

  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const lines = (text: string) => text.split('\n').map((l) => l.trim()).filter(Boolean);

  const save = async () => {
    setError('');
    if (!funder.trim() || !title.trim()) {
      setError(tr('Enter the funder and the report title.', 'निधीदाता व अहवालाचे शीर्षक लिहा.'));
      return;
    }
    if (!sources) {
      setError(tr('Load the figures for the period first.', 'आधी कालावधीचे आकडे आणा.'));
      return;
    }
    const outputs = sources.flatMap((s) =>
      s.figures
        .filter((f) => picked.has(figureId(s.id, f.key)))
        .map((f) => ({ value: showValue(f) || null, label: L(f.label, f.labelMr) })),
    );
    const report: ImpactReportInput = {
      title: title.trim(),
      funder: funder.trim(),
      reportType,
      campaign: campaign.trim(),
      periodStart: start,
      periodEnd: end,
      amountDisbursed: amount ? Number(amount) : null,
      childrenSupported: children ? Number(children) : 0,
      summary: summary.trim(),
      highlights: lines(highlights),
      // One activity per line; "Title: details" splits into a title and its text.
      activities: lines(activities).map((l) => {
        const i = l.indexOf(':');
        return i > 0 ? { title: l.slice(0, i).trim(), text: l.slice(i + 1).trim() } : { title: l, text: '' };
      }),
      outputs,
      stories: stories
        .filter((s) => s.title.trim())
        .map((s) => ({ title: s.title.trim(), nameChanged: s.nameChanged ? true : null, paragraphs: lines(s.text) })),
    };
    setSaving(true);
    try {
      onSaved(await api.createImpactReport(report));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 p-4 sm:p-5 shadow-xs space-y-5 text-xs">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">{tr('New impact report', 'नवीन परिणाम अहवाल')}</h2>
          <p className="text-slate-500 mt-0.5">
            {tr(
              'Key Outputs are counted from the School, Medical, Gate Register, SRP and Inventory records for the period.',
              'प्रमुख परिणाम या कालावधीतील शाळा, वैद्यकीय, गेट रजिस्टर, एसआरपी व इन्व्हेंटरीच्या नोंदींमधून मोजले जातात.',
            )}
          </p>
        </div>
        <button onClick={onCancel} aria-label={tr('Close', 'बंद करा')} className="p-1.5 text-slate-500 hover:bg-slate-100">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* 1. Report details */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className={label}>{tr('Funder', 'निधीदाता')} *</label>
          <input className={input} value={funder} onChange={(e) => setFunder(e.target.value)} placeholder="Give.do" />
        </div>
        <div className="sm:col-span-1 lg:col-span-2">
          <label className={label}>{tr('Report title', 'अहवालाचे शीर्षक')} *</label>
          <input className={input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={tr('Half-Yearly Impact Report', 'सहामाही परिणाम अहवाल')} />
        </div>
        <div>
          <label className={label}>{tr('Report type', 'अहवालाचा प्रकार')}</label>
          <select className={input} value={reportType} onChange={(e) => setReportType(e.target.value)}>
            <option value="Quarterly">{tr('Quarterly', 'तिमाही')}</option>
            <option value="Half-yearly">{tr('Half-yearly', 'सहामाही')}</option>
            <option value="Annual">{tr('Annual', 'वार्षिक')}</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className={label}>{tr('Campaign / project', 'मोहीम / प्रकल्प')}</label>
          <input className={input} value={campaign} onChange={(e) => setCampaign(e.target.value)} />
        </div>
        <div>
          <label className={label}>{tr('Amount disbursed (₹)', 'वितरित रक्कम (₹)')}</label>
          <input className={input} type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div>
          <label className={label}>{tr('Children supported', 'मदत मिळालेली मुले')}</label>
          <input className={input} type="number" min="0" value={children} onChange={(e) => setChildren(e.target.value)} />
        </div>
      </section>

      {/* 2. Period and figures */}
      <section className="space-y-3 border-t border-slate-100 pt-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className={label}>{tr('From', 'पासून')}</label>
            <input className={input} type="date" value={start} onChange={(e) => setStart(e.target.value)} />
          </div>
          <div>
            <label className={label}>{tr('To', 'पर्यंत')}</label>
            <input className={input} type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {periods.map((p) => (
              <button
                key={p.id}
                onClick={() => {
                  setStart(p.start);
                  setEnd(p.end);
                  setReportType(p.type);
                }}
                className={`px-2.5 py-1.5 border font-semibold ${
                  start === p.start && end === p.end ? 'border-[#039583] bg-[#039583]/10 text-[#039583]' : 'border-slate-300 hover:bg-slate-50'
                }`}
              >
                {tr(p.en, p.mr)}
              </button>
            ))}
          </div>
          <div>
            <label className={label}>{tr('Report language', 'अहवालाची भाषा')}</label>
            <select className={input} value={reportLang} onChange={(e) => setReportLang(e.target.value as 'en' | 'mr')}>
              <option value="en">English</option>
              <option value="mr">मराठी</option>
            </select>
          </div>
          <button
            onClick={loadFigures}
            disabled={loadingFigures}
            className="px-4 py-2 bg-[#023b77] hover:bg-[#023b77]/90 text-white font-bold flex items-center gap-1.5 disabled:opacity-60"
          >
            {loadingFigures ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            {sources ? tr('Reload figures', 'आकडे पुन्हा आणा') : tr('Get figures', 'आकडे आणा')}
          </button>
        </div>

        {sources && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {sources.map((s) => (
              <div key={s.id} className="border border-slate-200">
                <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 font-bold text-[#023b77]">{tr(s.name, s.nameMr)}</div>
                <div className="p-2 space-y-1">
                  {s.figures.length === 0 && <p className="px-1 py-2 text-slate-400">{tr('No data for this period', 'या कालावधीसाठी माहिती नाही')}</p>}
                  {s.figures.map((f) => {
                    const id = figureId(s.id, f.key);
                    return (
                      <label key={id} className="flex items-start gap-2 p-1.5 hover:bg-slate-50 cursor-pointer">
                        <input type="checkbox" className="mt-0.5" checked={picked.has(id)} onChange={() => toggle(id)} />
                        <span>
                          <b className="font-mono text-[#023b77]">{showValue(f)}</b> {L(f.label, f.labelMr)}
                        </span>
                      </label>
                    );
                  })}
                  {s.notes.map((n, i) => (
                    <p key={i} className="flex gap-1.5 p-1.5 text-amber-800 bg-amber-50">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      {tr(n.en, n.mr)}
                    </p>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. Narrative */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-3 border-t border-slate-100 pt-4">
        <div>
          <label className={label}>{tr('Key achievements (one per line)', 'प्रमुख यश (एका ओळीत एक)')}</label>
          <textarea className={input} rows={4} value={highlights} onChange={(e) => setHighlights(e.target.value)} />
        </div>
        <div>
          <label className={label}>{tr('Activities (one per line, "Title: details")', 'उपक्रम (एका ओळीत एक, "शीर्षक: तपशील")')}</label>
          <textarea className={input} rows={4} value={activities} onChange={(e) => setActivities(e.target.value)} />
        </div>
        <div className="lg:col-span-2">
          <label className={label}>{tr('Overall impact', 'एकूण परिणाम')}</label>
          <textarea className={input} rows={4} value={summary} onChange={(e) => setSummary(e.target.value)} />
        </div>
      </section>

      <section className="space-y-2 border-t border-slate-100 pt-4">
        <div className="flex items-center justify-between">
          <span className="font-bold text-slate-700">{tr('Beneficiary stories', 'लाभार्थी कथा')}</span>
          <button
            onClick={() => setStories((list) => [...list, { title: '', text: '', nameChanged: false }])}
            className="px-2.5 py-1 border border-slate-300 hover:bg-slate-50 font-semibold flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> {tr('Add story', 'कथा जोडा')}
          </button>
        </div>
        <p className="text-slate-500">{tr('Change the child’s name before adding a story.', 'कथा जोडण्यापूर्वी मुलाचे नाव बदला.')}</p>
        {stories.map((s, i) => (
          <div key={i} className="border border-slate-200 p-2 space-y-1.5">
            <div className="flex gap-2">
              <input
                className={input}
                value={s.title}
                placeholder={tr('Name (changed)', 'नाव (बदललेले)')}
                onChange={(e) => setStories((list) => list.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))}
              />
              <button
                onClick={() => setStories((list) => list.filter((_, j) => j !== i))}
                aria-label={tr('Remove story', 'कथा काढा')}
                className="px-2 text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
            <label className="flex items-center gap-2 text-slate-600">
              <input
                type="checkbox"
                checked={s.nameChanged}
                onChange={(e) => setStories((list) => list.map((x, j) => (j === i ? { ...x, nameChanged: e.target.checked } : x)))}
              />
              {tr('The name has been changed to protect the child', 'मुलाच्या संरक्षणासाठी नाव बदलले आहे')}
            </label>
            <textarea
              className={input}
              rows={3}
              value={s.text}
              placeholder={tr('One paragraph per line', 'एका ओळीत एक परिच्छेद')}
              onChange={(e) => setStories((list) => list.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
            />
          </div>
        ))}
      </section>

      {error && <p className="p-2.5 bg-rose-50 border border-rose-200 text-rose-800">{error}</p>}

      <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
        <button onClick={onCancel} className="px-4 py-2 bg-slate-100 hover:bg-slate-200 font-bold">
          {tr('Cancel', 'रद्द करा')}
        </button>
        <button
          onClick={save}
          disabled={saving}
          className="px-4 py-2 bg-[#039583] hover:bg-[#039583]/90 text-white font-bold flex items-center gap-1.5 disabled:opacity-60"
        >
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          {tr('Save report', 'अहवाल जतन करा')}
        </button>
      </div>
    </div>
  );
};
