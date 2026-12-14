import React from 'react';
import { BookOpen, ShieldCheck } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { DocumentLibrary } from '../components/DocumentLibrary';

type LibrarySection = React.ComponentProps<typeof DocumentLibrary>['sections'][number];

const GENERAL: LibrarySection = {
  section: 'registers',
  title: { en: 'Project Registers', mr: 'प्रकल्प रजिस्टर' },
  note: {
    en: 'Reception inward, district monthly, school, Akshay Bhandar, maintenance and resident attendance registers. Registers with typed entries can be searched here; check the scan before quoting a figure.',
    mr: 'स्वागत कक्ष आवक, जि. म. बा. मासिक, शाळा, अक्षय भांडार, मेन्टनन्स व उपस्थिती रजिस्टर. नोंदवलेल्या नोंदी येथे शोधता येतात; आकडा वापरण्यापूर्वी स्कॅन तपासा.',
  },
};

const SANJEEVANI: LibrarySection = {
  section: 'sanjeevani',
  title: { en: 'Sanjeevani (Medical) Registers', mr: 'संजीवनी (वैद्यकीय) रजिस्टर' },
  note: {
    en: 'Confidential health records of residents. Super Admin only; do not download to shared computers.',
    mr: 'निवासींच्या आरोग्याच्या गोपनीय नोंदी. फक्त मुख्य प्रशासक; सामायिक संगणकावर डाउनलोड करू नका.',
  },
};

/** Scanned project registers for Admins; the Sanjeevani medical registers are added for the Super Admin. */
export const ScannedRegisters: React.FC<{ isSuperAdmin: boolean }> = ({ isSuperAdmin }) => {
  const { tr } = useLanguage();
  return (
    <div className="p-6 space-y-6 bg-slate-50 text-slate-900 min-h-[calc(100vh-61px)] font-sans">
      <div className="border-b border-slate-200 pb-5">
        {isSuperAdmin && (
          <div className="text-xs font-semibold text-amber-700 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{tr('Includes Super Admin-only medical registers', 'फक्त मुख्य प्रशासकांसाठीची वैद्यकीय रजिस्टर समाविष्ट')}</span>
          </div>
        )}
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 mt-0.5 flex items-center gap-2">
          <BookOpen className="w-6 h-6 text-[#023b77]" />
          {tr('Scanned Registers', 'स्कॅन केलेली रजिस्टर')}
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          {tr(
            'Original handwritten registers of the project, with typed-in entries where they have been transcribed.',
            'प्रकल्पाची मूळ हस्तलिखित रजिस्टर; नोंदवलेल्या रजिस्टरच्या नोंदी शोधण्यायोग्य.',
          )}
        </p>
      </div>
      <DocumentLibrary sections={isSuperAdmin ? [GENERAL, SANJEEVANI] : [GENERAL]} />
    </div>
  );
};
