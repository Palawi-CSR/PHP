import React, { useState } from 'react';
import { Plus, Printer, Trash2, Copy, Check } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { COMPLIANCE, ORG, TRUSTEES, amountInWords, formatLongDate, formatShortDate, printDocument, rupees, todayIso } from '../data/orgProfile';
import { OrgLetterhead, OrgSignatures } from './OrgLetterhead';

/**
 * Official proposal & letter formats used by Prabha Hira Pratishthan (Palawi Project).
 * Each format reproduces the structure and standard wording of the organisation's
 * own documents (CSR covering letters, proposals, utilisation certificates, etc.).
 */

type FormatId =
  | 'covering'
  | 'fullProposal'
  | 'projectDetails'
  | 'itemRequest'
  | 'requirements'
  | 'capitalProject'
  | 'toyDrive'
  | 'appeal'
  | 'mou'
  | 'dueDiligence'
  | 'utilisation'
  | 'thankYou'
  | 'declaration';

type Field = 'outwardNo' | 'recipient' | 'address' | 'subject' | 'projectTitle' | 'items' | 'points' | 'body' | 'amount' | 'heading' | 'period';

interface LineItem {
  particulars: string;
  details: string;
  qty: string;
  amount: string;
}

interface FormatDef {
  id: FormatId;
  en: string;
  mr: string;
  hint: { en: string; mr: string };
  fields: Field[];
  /** Column labels for the line-item editor. */
  itemLabels?: { particulars: string; details?: string; qty?: string; amount?: string };
  defaults: {
    subject?: string;
    projectTitle?: string;
    heading?: string;
    body?: string;
    points?: string;
    amount?: number;
    period?: string;
    items?: LineItem[];
  };
}

const item = (particulars: string, qty = '', amount = '', details = ''): LineItem => ({ particulars, details, qty, amount });

const FORMATS: FormatDef[] = [
  {
    id: 'covering',
    en: 'CSR Covering / Appeal Letter',
    mr: 'सीएसआर विनंती / आवाहन पत्र',
    hint: {
      en: 'Covering letter to a company Board & CSR team requesting funds for specific programmes.',
      mr: 'विशिष्ट उपक्रमांसाठी निधीची विनंती करणारे कंपनीच्या संचालक मंडळ व सीएसआर टीमला पत्र.',
    },
    fields: ['recipient', 'subject', 'items', 'body'],
    itemLabels: { particulars: 'Programme', details: 'What the support covers', amount: 'Amount (₹)' },
    defaults: {
      subject: 'Request for CSR Support for Food Grain, Nutrition Support & School Digitization at Palawi Project.',
      body: '',
      items: [
        item(
          'Poshan Saathi Programme (Food Grain and Nutrition Supplements Support)',
          '',
          '1275000',
          'This support will help provide daily food grains, pulses, protein-rich nutrition, breakfast, snacks and special diet support for HIV positive children and vulnerable residents. Proper nutrition is essential for children on regular medication and directly supports their immunity, health, school attendance and emotional wellbeing.'
        ),
        item(
          'Digital Classroom Initiative',
          '',
          '650000',
          'We request support for 3 digital classroom boards for Palawi Dnyanmandir School, our self-reliant, non-granted school. These digital boards will help bridge the rural digital education gap and provide our children with better visual, interactive and confidence-building learning opportunities in subjects like science, mathematics, languages and general knowledge.'
        ),
      ],
    },
  },
  {
    id: 'fullProposal',
    en: 'Full CSR Proposal',
    mr: 'संपूर्ण सीएसआर प्रस्ताव',
    hint: {
      en: 'Complete proposal: About Palawi, vision, projects, support table, compliance and bank details.',
      mr: 'संपूर्ण प्रस्ताव: पालवीविषयी, ध्येय, प्रकल्प, सहाय्य तक्ता, अनुपालन व बँक तपशील.',
    },
    fields: ['outwardNo', 'recipient', 'address', 'projectTitle'],
    defaults: { projectTitle: 'Holistic Care & Empowerment for HIV+ Children & Women' },
  },
  {
    id: 'projectDetails',
    en: 'Project Details (Organisation Profile)',
    mr: 'प्रकल्प तपशील (संस्था परिचय)',
    hint: {
      en: 'Introduction, heads of organisation, focus areas, all 9 projects and awards.',
      mr: 'परिचय, संस्थेचे प्रमुख, कार्यक्षेत्रे, सर्व ९ प्रकल्प व पुरस्कार.',
    },
    fields: ['recipient'],
    defaults: {},
  },
  {
    id: 'itemRequest',
    en: 'In-Kind / Item Request Letter',
    mr: 'वस्तू स्वरूपात मदतीची विनंती',
    hint: {
      en: 'Request for specific items (digital boards, cupboards, van…) with a requirement table and expected impact.',
      mr: 'विशिष्ट वस्तूंसाठी विनंती (डिजिटल बोर्ड, कपाटे, वाहन…) — गरजेचा तक्ता व अपेक्षित परिणाम.',
    },
    fields: ['outwardNo', 'recipient', 'subject', 'body', 'items', 'points'],
    itemLabels: { particulars: 'Particulars', qty: 'Quantity' },
    defaults: {
      subject: 'Request for in-kind donation of four Teachmint Digital Classroom Boards',
      body:
        'Palawi Dnyan Mandir School provides inclusive education from pre-primary to Class 10 to approximately 150 children, including Palawi residents and students from economically disadvantaged families. To strengthen classroom teaching and provide equal access to modern learning resources, we respectfully request {company} to support the school through an in-kind donation of four digital classroom boards.',
      items: [
        item('Teachmint Digital Classroom Board 75" with standard software, accessories and classroom installation', '4 Units'),
        item('Teacher orientation, warranty and technical support', 'As applicable'),
      ],
      points: [
        'Enable interactive teaching through videos, diagrams, presentations, digital textbooks and educational applications.',
        "Improve students' conceptual understanding, participation and interest, particularly in Science, Mathematics, Languages and Social Studies.",
        'Develop digital literacy among approximately 150 students each year and strengthen teachers\' classroom delivery.',
        'Reduce the digital learning gap for children from vulnerable and economically disadvantaged backgrounds.',
      ].join('\n'),
    },
  },
  {
    id: 'requirements',
    en: 'Requirements List',
    mr: 'गरजांची यादी',
    hint: {
      en: 'Table of required items with quantity and tentative price (capital or monthly list).',
      mr: 'आवश्यक वस्तूंचा तक्ता — नग व अंदाजे किंमत (भांडवली किंवा मासिक यादी).',
    },
    fields: ['recipient', 'heading', 'items'],
    itemLabels: { particulars: 'Name', qty: 'Quantity', amount: 'Tentative Price' },
    defaults: {
      heading: 'REQUIREMENTS LIST',
      items: [
        item('Water purifier 60 liters', '2', '52,000/- each'),
        item('Bicycle (8 to 12 years, after 12)', '30', '1,15,000/-'),
        item('Water bottle 1 liter (Milton)', '100', '36,900/-'),
        item('Iron cupboard with compartments 6 feet, 4 feet', '5', '1,50,000/-'),
        item('Iron cupboard with glass locker for storing books 6 feet, 4 feet', '5', '1,50,000/-'),
        item('Science toys (age groups 6 to 10, 12 to 15, 15 to 18)', '100', 'Tentative 1,00,000/-'),
        item('Printer (Canon G 670)', '2', '15,000/- each'),
        item('School seating Bench', '50', '2,77,250/-'),
        item('White board', '5', '10,000/- each'),
        item('Digital classroom board (55" to 65") 8 / 128 GB', '4', '85,000/- each'),
        item('Laptop 8 GB RAM 1TB', '2', '65,000/- each'),
        item('Projector + Screen', '1', '55,000/-'),
        item('Force Motors Kruzer B 6 model', '1', '17,80,000/-'),
      ],
    },
  },
  {
    id: 'capitalProject',
    en: 'Construction / Capital Project Proposal',
    mr: 'बांधकाम / भांडवली प्रकल्प प्रस्ताव',
    hint: {
      en: 'Request for a building or infrastructure project (e.g. Palawi Apna Ghar) with components, support options and outcomes.',
      mr: 'इमारत किंवा पायाभूत प्रकल्पासाठी विनंती (उदा. पालवी अपना घर) — घटक, सहाय्याचे पर्याय व परिणाम.',
    },
    fields: ['outwardNo', 'recipient', 'subject', 'projectTitle', 'body', 'items', 'points'],
    itemLabels: { particulars: 'Component', amount: 'Estimated cost (₹)' },
    defaults: {
      subject: 'CSR Support Request for "Palawi Apna Ghar" – Safe Home & Rehabilitation Centre for Destitute Women',
      projectTitle: 'Palawi Apna Ghar (Destitute Women Shelter & Rehabilitation) – Construction + Setup',
      body:
        'Across our field work, we are increasingly encountering women who are homeless, abused, abandoned, or financially dependent, with no safe place to go. Many face repeated violence, mental trauma, health neglect, and social rejection. A secure residential facility is often the difference between returning to unsafe environments and beginning a protected rehabilitation journey.',
      items: [
        item('Dormitories / rooms'),
        item('Kitchen & dining'),
        item('Washroom block'),
        item('Counselling room and office / admin space'),
        item('Boundary wall & safety systems'),
        item('Electrical, plumbing, flooring and essential fittings'),
      ],
      points: [
        'Immediate safe shelter for women in crisis',
        'Reduced risk of repeat violence and homelessness',
        'Access to counselling and rehabilitation pathways',
        'Improved health, stability, and dignified reintegration',
      ].join('\n'),
    },
  },
  {
    id: 'toyDrive',
    en: 'Toy / In-Kind Collection Drive Letter',
    mr: 'खेळणी / वस्तू संकलन मोहीम पत्र',
    hint: {
      en: 'Invites a company to run a new-toy (or other in-kind) collection drive, with an age-wise wish list.',
      mr: 'कंपनीला नवीन खेळणी (किंवा इतर वस्तू) संकलन मोहिमेसाठी आमंत्रण — वयोगटानुसार यादीसह.',
    },
    fields: ['outwardNo', 'recipient', 'subject', 'items'],
    itemLabels: { particulars: 'Age group', details: 'Suggested toys & activities', qty: 'Qty (sets)' },
    defaults: {
      subject:
        'Request for Partnership – Collection of Educational, Developmental and Recreational Toys for 150 Children at Palawi Care Home',
      items: [
        item('Ages 1-2 | Sensory discovery & early motor skills', '59', '', 'Stacking rings and nesting cups, large shape sorters, soft sensory balls, picture / board books, large inset puzzles, push-along toys'),
        item('Ages 3-5 | Colour learning, make-believe & coordination', '76', '', 'Colour-matching boards, large interlocking blocks, pretend doctor and kitchen sets, alphabet and counting sets, 12-24 piece jigsaws, non-toxic art and modelling kits'),
        item('Ages 6-9 | Exploration, games & confidence', '66', '', 'Jigsaw puzzles (50-100 pieces), chess boards, construction gears, nature / magnifier kits, craft kits, cooperative board games, soft-ball cricket kits'),
        item('Ages 10-13 | Strategy, sports & practical science', '74', '', 'Chess and strategy games, cricket kits, badminton rackets and shuttles, lagori sets, puzzle cubes, beginner snap-circuit and no-flame science kits'),
        item('Ages 14-17 | Robotics, innovation & teamwork', '68', '', 'Mechanical and programmable robotics kits, electronics kits, engineering / bridge-building sets, science demonstration kits, 3D puzzles, multi-sport sets'),
      ],
    },
  },
  {
    id: 'appeal',
    en: 'Public Donation Appeal / Child Sponsorship',
    mr: 'सार्वजनिक देणगी आवाहन / बाल प्रायोजकत्व',
    hint: {
      en: 'General appeal to individual donors with child sponsorship amount, ways to help and bank details.',
      mr: 'वैयक्तिक देणगीदारांसाठी सर्वसाधारण आवाहन — बाल प्रायोजकत्व रक्कम, मदतीचे मार्ग व बँक तपशील.',
    },
    fields: ['amount'],
    defaults: { amount: 1750 },
  },
  {
    id: 'mou',
    en: 'MOU with CSR Partner',
    mr: 'सीएसआर भागीदारासोबत सामंजस्य करार',
    hint: {
      en: "Memorandum of Understanding: purpose, contribution, both parties' undertakings (receipt, 10BE, UC, impact report) and signatures.",
      mr: 'सामंजस्य करार: उद्देश, योगदान, दोन्ही पक्षांच्या जबाबदाऱ्या (पावती, १०बीई, यूसी, परिणाम अहवाल) व स्वाक्षऱ्या.',
    },
    fields: ['recipient', 'address', 'projectTitle', 'amount', 'period'],
    defaults: {
      projectTitle: 'Palawi HIV Positive Orphan Children Care Home Food Grain Support',
      amount: 300000,
      period: 'April 2026 to March 2027',
    },
  },
  {
    id: 'dueDiligence',
    en: 'NGO Due Diligence Form',
    mr: 'एनजीओ ड्यू डिलिजन्स फॉर्म',
    hint: {
      en: 'Filled due-diligence form: basic information, registrations, projects, pending needs and areas of synergy.',
      mr: 'भरलेला ड्यू-डिलिजन्स फॉर्म: मूलभूत माहिती, नोंदण्या, प्रकल्प, प्रलंबित गरजा व सहकार्याची क्षेत्रे.',
    },
    fields: ['recipient', 'items', 'body'],
    itemLabels: { particulars: 'Item', qty: 'Nos.' },
    defaults: {
      body:
        'Palawi believes that all children have a fundamental right to a loving, fun-filled childhood with access to health, education, and a safe and stigma-free environment, and has given a lifetime commitment to their educational, nutritional, medical and recreational needs. We aim to provide vocational training and bring the children into society\'s mainstream, as they face discrimination every day because of HIV. {company} can help us train these children to become self-sufficient and stand for themselves in society through vocational courses, access to education, income generation and a life with dignity.',
      items: [
        item('Cupboard (Godrej)', '10'),
        item('Library cupboard', '10'),
        item('Computer', '20'),
        item('Laptop', '2'),
        item('Ceiling fan', '20'),
        item('Computer table', '20'),
        item('Bunk bed', '50'),
        item('Mattress', '100'),
        item('UPS', '20'),
      ],
    },
  },
  {
    id: 'utilisation',
    en: 'CSR Funds Utilisation Certificate',
    mr: 'सीएसआर निधी वापर प्रमाणपत्र',
    hint: {
      en: 'Statutory certificate confirming utilisation of CSR funds (Companies Act 2013, Sec. 135).',
      mr: 'सीएसआर निधीच्या वापराची खात्री देणारे वैधानिक प्रमाणपत्र (कंपनी कायदा २०१३, कलम १३५).',
    },
    fields: ['recipient', 'address', 'amount', 'items'],
    itemLabels: { particulars: 'Other contributor', amount: 'Amount (₹)' },
    defaults: { amount: 137280, items: [] },
  },
  {
    id: 'thankYou',
    en: 'Thank-You Letter',
    mr: 'आभार पत्र',
    hint: {
      en: 'Thank-you letter to a donor company for a specific donation.',
      mr: 'विशिष्ट देणगीबद्दल दाता कंपनीला आभार पत्र.',
    },
    fields: ['recipient', 'address', 'subject', 'body'],
    defaults: {
      subject: 'Thank you letter for the Donation of Laptops for Palawi Dnyanmandir School for 150 HIV+ Positive Children.',
      body:
        'We would like to extend our warm thank you for your support in the form of 2 laptops. These devices will enable our students to access e-learning materials, enhance their computer literacy, and prepare them for the professional world.',
    },
  },
  {
    id: 'declaration',
    en: 'Non-Political Declaration',
    mr: 'अराजकीय असल्याचे घोषणापत्र',
    hint: {
      en: 'Declaration that the trust does not take part in political activities.',
      mr: 'संस्था कोणत्याही राजकीय उपक्रमात सहभागी नसल्याचे घोषणापत्र.',
    },
    fields: [],
    defaults: {},
  },
];

const parseAmount = (s: string) => Number(String(s).replace(/[^0-9.]/g, '')) || 0;

const fillCompany = (text: string, company: string) => text.split('{company}').join(company || 'your organisation');

export const ProposalFormats: React.FC = () => {
  const { tr, language } = useLanguage();

  const [formatId, setFormatId] = useState<FormatId>('covering');
  const fmt = FORMATS.find((f) => f.id === formatId)!;

  // Shared across formats (recipient details stay when switching format).
  const [outwardNo, setOutwardNo] = useState('78/26');
  const [date, setDate] = useState(todayIso());
  const [company, setCompany] = useState('Jaquar & Company Pvt. Ltd.');
  const [contactName, setContactName] = useState('');
  const [address, setAddress] = useState('');
  const [place, setPlace] = useState('Pandharpur');

  // Format-specific content (reset to the format's sample text when switching).
  const [subject, setSubject] = useState(fmt.defaults.subject ?? '');
  const [projectTitle, setProjectTitle] = useState(fmt.defaults.projectTitle ?? '');
  const [heading, setHeading] = useState(fmt.defaults.heading ?? '');
  const [body, setBody] = useState(fmt.defaults.body ?? '');
  const [points, setPoints] = useState(fmt.defaults.points ?? '');
  const [amount, setAmount] = useState<number>(fmt.defaults.amount ?? 0);
  const [period, setPeriod] = useState(fmt.defaults.period ?? '');
  const [items, setItems] = useState<LineItem[]>(fmt.defaults.items ?? []);
  const [copied, setCopied] = useState(false);

  const selectFormat = (id: FormatId) => {
    const next = FORMATS.find((f) => f.id === id)!;
    setFormatId(id);
    setSubject(next.defaults.subject ?? '');
    setProjectTitle(next.defaults.projectTitle ?? '');
    setHeading(next.defaults.heading ?? '');
    setBody(next.defaults.body ?? '');
    setPoints(next.defaults.points ?? '');
    setAmount(next.defaults.amount ?? 0);
    setPeriod(next.defaults.period ?? '');
    setItems(next.defaults.items ?? []);
  };

  const updateItem = (idx: number, patch: Partial<LineItem>) =>
    setItems((list) => list.map((it, i) => (i === idx ? { ...it, ...patch } : it)));

  const has = (f: Field) => fmt.fields.includes(f);
  const pointList = points.split('\n').map((p) => p.trim()).filter(Boolean);
  const itemsTotal = items.reduce((sum, it) => sum + parseAmount(it.amount), 0);
  const companyShort = company || 'your organisation';

  const fileName = `${fmt.en} - ${company || ORG.trustName} ${formatShortDate(date).split('/').join('-')}`;

  const handleCopy = () => {
    const el = document.getElementById('palawi-format-doc');
    if (!el) return;
    navigator.clipboard.writeText(el.innerText);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  const inputCls =
    'w-full bg-slate-50 border border-slate-200 p-2.5 text-slate-800 font-medium focus:outline-none focus:border-[#039583]';
  const labelCls = 'block text-slate-700 font-bold mb-1';

  /* ----------------------------- Recipient block ----------------------------- */
  const ToBlock = ({ boardTeam }: { boardTeam?: boolean }) => (
    <div className="mb-3">
      <div>To,</div>
      {contactName && <div>{contactName}</div>}
      {boardTeam && !contactName && <div>Hon. Esteemed Board Member's &amp; CSR Team,</div>}
      {company && <div className="font-bold">{company}</div>}
      {address &&
        address.split('\n').map((line, i) => (
          <div key={i}>{line}</div>
        ))}
    </div>
  );

  /* ------------------------------- Documents -------------------------------- */
  const renderDocument = () => {
    switch (formatId) {
      case 'covering':
        return (
          <>
            <div className="letter-meta">
              <span />
              <span>Date: {formatLongDate(date)}</span>
            </div>
            <ToBlock boardTeam />
            <p>
              <b>Subject: {subject}</b>
            </p>
            <p>Respected Members of the Board,</p>
            <p>
              Warm greetings from Prabha Hira Pratishthan – Palawi Project, located at Pandharpur, District Solapur,
              Maharashtra.
            </p>
            <p>
              We respectfully submit this request for CSR support towards the care, nutrition and education of HIV
              positive orphan children, vulnerable children, young adults and women living at Palawi. For the last 25
              years, Palawi has been working for one of the most marginalised communities in rural Maharashtra: children
              and women affected by HIV/AIDS, orphanhood, abandonment, poverty &amp; social stigma.
            </p>
            <p>
              Today, Palawi supports 150+ children, young adults and women, many of whom have faced rejection and
              discrimination only because of their health status or life circumstances.
            </p>
            {body && <p>{fillCompany(body, companyShort)}</p>}
            <p>
              Through this proposal, we humbly request {companyShort}'s CSR support for the following{' '}
              {items.length === 1 ? 'area' : `${items.length} urgent and meaningful areas`}:
            </p>
            <ol>
              {items.map((it, i) => (
                <li key={i} className="mb-2">
                  <b>
                    {it.particulars}
                    {parseAmount(it.amount) > 0 && ` – ₹${rupees(parseAmount(it.amount))}`}
                  </b>
                  {it.details && <div className="text-justify">{fillCompany(it.details, companyShort)}</div>}
                </li>
              ))}
            </ol>
            <p>
              <b>
                Total CSR Funds Requested: ₹{rupees(itemsTotal)} (Rupees {amountInWords(itemsTotal)} Only)
              </b>
            </p>
            <p>
              This CSR support will align with key development areas such as nutrition, health care, quality education,
              support for vulnerable children and women, reduced inequalities and rural development. It will also
              contribute to SDGs including SDG 2 – Zero Hunger, SDG 3 – Good Health and Well-being, SDG 4 – Quality
              Education, SDG 5 – Gender Equality and SDG 10 – Reduced Inequalities.
            </p>
            <p>
              We assure the {companyShort} Board &amp; CSR Team of complete transparency through project-wise budget,
              bills, photographs, utilisation certificate, impact report and periodic updates. We would also be honoured to
              welcome the {companyShort} team to visit Palawi &amp; witness the work personally.
            </p>
            <p>
              We sincerely request {companyShort} to consider this partnership as an opportunity to bring dignity,
              nutrition, education and hope to children and women who are among the most excluded sections of society.
            </p>
            <p>With warm regards,</p>
            <OrgSignatures />
          </>
        );

      case 'fullProposal':
        return (
          <>
            <div className="letter-meta">
              <span>Out.No. {outwardNo}</span>
              <span>Date: {formatShortDate(date)}</span>
            </div>
            <h1>CSR Proposal by Prabha Hira Pratishthan</h1>
            <ToBlock />
            <p>
              <b>Submitted by:</b> Prabha Hira Pratishthan (Palawi Project), Pandharpur
              <br />
              <b>Project Title:</b> {projectTitle}
            </p>

            <h2>1. About Palawi</h2>
            <p>
              Palawi under Prabha Hira Pratishthan was founded in 2001 by Mangal Shah (Founder President) and her daughter
              Dimple Ghadge (Founder Secretary). In the last 25 years we continue to meet the urgency of the challenges
              faced by vulnerable and marginalized CLWHA/PLWHA (children and people living with HIV/AIDS). The Palawi
              mission is focused on providing solutions and system-change for people living with HIV/AIDS, with a
              holistic approach towards ensuring a better life for HIV positive orphan children, women, and the HIV
              positive population in general.
            </p>
            <p>
              Today, Palawi is home to over 150+ HIV+ orphan children and young adults (ages 1 to 26), providing them with
              shelter, nutrition, medical care, education, and emotional support. Through the Care Home, 6000+ children
              have received shelter, nutrition, healthcare, and education. Our HIV/AIDS awareness initiative has educated
              15,00,000 students, youth and people, while 38,000 underprivileged children have gained knowledge and skills
              for a brighter future.
            </p>
            <p>
              <i>
                "Since inception, Palawi Project, Prabha Hira Pratishthan has zero mortality — one of the only few
                organisations to achieve this milestone."
              </i>{' '}
              Palawi Project runs purely on donations and CSR support.
            </p>

            <h2>2. Vision &amp; Mission</h2>
            <ul>
              <li>
                <b>Vision:</b> A just, stigma-free society where HIV+ individuals live with dignity.
              </li>
              <li>
                <b>Mission:</b> Provide lifelong support and systemic change for HIV+ children and women through
                residential care, health, education, and vocational empowerment.
              </li>
            </ul>

            <h2>3. CSR Collaboration Objective</h2>
            <p>
              We seek a CSR partnership with {companyShort} to sustain and expand the Palawi programmes, with daily running
              costs supported through corporate social responsibility. This proposal outlines the areas where your support
              can directly impact lives.
            </p>

            <h2>4. Key Projects Needing Support</h2>
            <ul>
              <li><b>Residential Care:</b> Shelter for 150+ HIV-positive orphan children, young adults, and women (ages 1 to 26).</li>
              <li><b>Education:</b> Running a self-reliant school (since 2013) with 117+ students, without government aid.</li>
              <li><b>Medical Assistance:</b> Essential healthcare, ART treatment, and counselling through Palawi Sanjeevani, a 7-bed medical care unit.</li>
              <li><b>Nutrition &amp; Hygiene:</b> Daily nutritious meals, sanitation, and personal hygiene support.</li>
              <li><b>Skill Development:</b> Training in tailoring, farming, and handicrafts for economic self-reliance.</li>
              <li><b>Awareness &amp; Advocacy:</b> HIV/AIDS awareness campaigns and community outreach programmes.</li>
            </ul>
            <p>
              <b>How You Can Support</b>
            </p>
            <table>
              <thead>
                <tr>
                  <th>Project Name</th>
                  <th>Description</th>
                  <th>Daily Beneficiaries</th>
                </tr>
              </thead>
              <tbody>
                <tr><td>1. Palawi Sangopan (Child Care)</td><td>Complete residential care for HIV+ orphans</td><td>150</td></tr>
                <tr><td>2. Shree Naivaidyam Seva</td><td>Daily meals at ART Centre for poor patients</td><td>200 patients</td></tr>
                <tr><td>3. Palawi Dnyanmandir (School)</td><td>School for HIV+ children (Std 1-10)</td><td>117 students</td></tr>
                <tr><td>4. Palawi Sanjeevani Medical Unit</td><td>7-bed medical care + counselling</td><td>25-30 patients</td></tr>
                <tr><td>5. Palawi Apna Ghar</td><td>Residential support for destitute women, senior citizens</td><td>50+</td></tr>
                <tr><td>6. Palawi Creations (Vocational &amp; Skill Training)</td><td>Art, quilts, tailoring, crafts, computers</td><td>50 youths</td></tr>
              </tbody>
            </table>
            <p>
              <b>Total Daily Operational Cost: ₹36,875/-</b> &nbsp;|&nbsp; <b>Monthly Estimate (30 Days): ₹11,06,250/-</b>
            </p>

            <h2>5. CSR Impact Possibilities</h2>
            <ul>
              <li>Sponsor daily meals (₹7,000/day)</li>
              <li>Adopt a child or woman (₹3,000/month/beneficiary)</li>
              <li>Fund the school or medical unit monthly</li>
              <li>Set up solar systems, ambulances, or digital labs</li>
              <li>Engage employees in volunteering or fundraising campaigns</li>
            </ul>

            <h2>6. Past CSR Collaborations</h2>
            <p>
              Companies like Seagate, IDBI, Burns and McDonnell have previously supported us through an eco ambulance
              donation, a solar water heating system, and food &amp; educational support. We welcome an MoU, reporting
              cycle, and site visits to ensure transparency.
            </p>

            <h2>7. Legal Status &amp; Compliance</h2>
            <ul>
              <li>
                Public trust registered under the {COMPLIANCE.trust.act} (Reg. No. {COMPLIANCE.trust.number}, dated{' '}
                {COMPLIANCE.trust.date}); working since 2001
              </li>
              <li>
                12A registration: {COMPLIANCE.reg12A.number} ({COMPLIANCE.reg12A.section}), valid for{' '}
                {COMPLIANCE.reg12A.validity}
              </li>
              <li>
                80G approval: {COMPLIANCE.reg80G.number}, valid for {COMPLIANCE.reg80G.validity}
              </li>
              <li>
                CSR-1 registration with the {COMPLIANCE.csr1.authority}: {COMPLIANCE.csr1.number} (since {COMPLIANCE.csr1.date})
              </li>
              <li>
                PAN: {COMPLIANCE.pan.number} &nbsp;|&nbsp; TAN: {COMPLIANCE.tan}
              </li>
              <li>
                {COMPLIANCE.iso.standard} certified (Certificate No. {COMPLIANCE.iso.number}, valid until {COMPLIANCE.iso.validUntil})
              </li>
              <li>Annual audit &amp; CSR utilisation report available</li>
            </ul>

            <h2>8. Bank &amp; Contact Details</h2>
            <table>
              <tbody>
                <tr><td>Name</td><td>{ORG.trustName}</td></tr>
                <tr><td>Bank</td><td>{ORG.bank.name}</td></tr>
                <tr><td>Account No.</td><td>{ORG.bank.account}</td></tr>
                <tr><td>IFSC</td><td>{ORG.bank.ifsc}</td></tr>
                <tr><td>Branch</td><td>{ORG.bank.branch}</td></tr>
                <tr><td>Contact</td><td>{ORG.poc.name} ({ORG.poc.phone}), {ORG.secretary} ({ORG.phone})</td></tr>
                <tr><td>Email</td><td>{ORG.email}</td></tr>
              </tbody>
            </table>

            <h2>9. Attachments</h2>
            <ul>
              <li>Budget Breakdown</li>
              <li>Photos &amp; Media Coverage</li>
              <li>Trust Registration, 12A, 80G, CSR-1, PAN and ISO 9001:2015 certificate copies</li>
              <li>Trustee List</li>
            </ul>
            <OrgSignatures />
          </>
        );

      case 'projectDetails':
        return (
          <>
            <div className="letter-meta">
              <span />
              <span>Date: {formatLongDate(date)}</span>
            </div>
            <ToBlock boardTeam />
            <p>
              <b>INTRODUCTION: Details about Palawi project for 150 HIV+ Orphan Children &amp; Women</b>
            </p>
            <p>
              The project Palawi under Prabha Hira Pratishthan (Reg. No: {ORG.regNo}) was founded in 2001. In the last 25
              years we continue to meet the urgency of the challenges faced by vulnerable and marginalized CLWHA/PLWHA
              (children and people living with HIV/AIDS). The Palawi mission is focused on providing solutions and
              system-change for people living with HIV/AIDS.
            </p>
            <p>
              <b>Details of the head of the organisation:</b> 1. Mangal Shah (Founder President) &nbsp; 2. Dimple Ghadge
              (Founder Secretary)
            </p>
            <p>
              Providing a holistic approach towards ensuring a better life of HIV positive orphan children, women, and HIV
              positive population in general: residential care-home for HIV positive orphan children, food &amp; nutrition,
              education, medical assistance, hygiene &amp; sanitation, skill development and vocational training, and
              awareness campaigns.
            </p>
            <h2>Program Objective</h2>
            <p>
              The Palawi Care Home is the direct service for 150 children and young adults living with HIV/AIDS. The care
              home furnishes daily nutrition, educational needs, school, medical requirements, psychological assistance,
              counselling, recreational needs, vocational training and employment.
            </p>
            <h2>Key Focus Areas</h2>
            <ul>
              <li><b>Residential Care:</b> Shelter for 150+ HIV-positive orphan children, young adults, and women (ages 0 to 26).</li>
              <li><b>Education:</b> Running a self-reliant school (since 2013) with 117+ students, without government aid.</li>
              <li><b>Medical Assistance:</b> Essential healthcare, ART treatment, and counselling through Palawi Sanjeevani, a 7-bed medical care unit.</li>
              <li><b>Nutrition &amp; Hygiene:</b> Daily nutritious meals, sanitation, and personal hygiene support.</li>
              <li><b>Skill Development:</b> Training in tailoring, farming, and handicrafts for economic self-reliance.</li>
              <li><b>Awareness &amp; Advocacy:</b> HIV/AIDS awareness campaigns and community outreach programmes.</li>
            </ul>
            <h2>Projects</h2>
            <ol>
              <li><b>Palawi Sangopan Project</b> – Core project offering housing, food, medical aid, and education to 150+ HIV positive orphan children and women.</li>
              <li><b>Palawi Dnyanmandir School</b> – Self-sustained non-granted school providing formal education (Class 1 to 10) to HIV positive and financially weaker students. No government funding; runs entirely on donations.</li>
              <li><b>Palawi Sanjeevani – 7-bed Medical Care Unit</b> – Visiting medical officer, nurse, and counsellor; supports ART treatment, psychological well-being, and emergency care.</li>
              <li><b>Palawi Shree Naivaidyam Seva &amp; Community Kitchen</b> – Daily meals to residents and destitute individuals in Pandharpur, including at hospitals and railway stations.</li>
              <li><b>Palawi Parisparsh Project</b> – Supports 32+ underprivileged children from slum and rag-picking communities with education and vocational training.</li>
              <li><b>Palawi Apna Ghar</b> – Home for destitute women, rape survivors, domestic violence survivors and senior citizens; 200+ rehabilitated, 50+ currently residing.</li>
              <li><b>Hirkani Project – Women's Empowerment &amp; Shelter</b> – Rehabilitation into the family, counselling, psychiatric help, vocational training and employment support.</li>
              <li><b>Palawi Goshala – Dairy Farming for Nutrition</b> – 10+ cows providing fresh milk for children and residents.</li>
              <li><b>Palawi Creations</b> – Income generation through handicrafts, tailoring and organic farming; 70+ handmade products.</li>
            </ol>
            <h2>Impact &amp; Achievements</h2>
            <ul>
              <li>Only NGO in Maharashtra working with 3 generations together with a holistic approach to HIV positive orphan care.</li>
              <li>Rescued and rehabilitated 1000+ HIV positive orphans, abandoned children, and women.</li>
              <li>Facilitated education for 150+ children, ensuring zero dropouts.</li>
              <li>Loksatta Durga Award to Mangal Shah; Shining World Compassion Award by Supreme Master Ching Hai, Taiwan (2021).</li>
              <li>IBN Lokmat Mukta Sanman 2025; London Book of Records; nomination for the Amazing Indians Award.</li>
              <li>Punyashlok Ahilyadevi Holkar Solapur University Lifetime Achievement Award.</li>
            </ul>
            <OrgSignatures />
          </>
        );

      case 'itemRequest':
        return (
          <>
            <div className="letter-meta">
              <span>Outward No: {outwardNo}</span>
              <span>Date: {formatShortDate(date)}</span>
            </div>
            <ToBlock />
            <p>
              <b>Subject: {subject}</b>
            </p>
            <p>Respected Sir/Madam,</p>
            <p>
              Greetings from Prabha Hira Pratishthan's Palawi Project, Pandharpur. Since 2001, Palawi has been providing
              residential care, education, healthcare, nutrition, counselling and rehabilitation support to children and
              women living with HIV and those facing abandonment or difficult social circumstances.
            </p>
            {body && <p>{fillCompany(body, companyShort)}</p>}
            <p>
              <b>Proposed Requirement</b>
            </p>
            <table>
              <thead>
                <tr>
                  <th style={{ width: '8%' }}>Sr.</th>
                  <th>Particulars</th>
                  <th style={{ width: '22%' }}>Quantity</th>
                </tr>
              </thead>
              <tbody>
                {items.map((it, i) => (
                  <tr key={i}>
                    <td>{i + 1}</td>
                    <td>{it.particulars}</td>
                    <td>{it.qty}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {pointList.length > 0 && (
              <>
                <p>
                  <b>Purpose and Expected Impact</b>
                </p>
                <ul>
                  {pointList.map((p, i) => (
                    <li key={i}>{fillCompany(p, companyShort)}</li>
                  ))}
                </ul>
              </>
            )}
            <p>
              Prabha Hira Pratishthan will ensure the secure installation, responsible use, regular maintenance and
              appropriate monitoring of the donated items. We will share acknowledgement, photographs and utilisation
              updates with {companyShort}. This support will create a lasting resource and help our children learn and
              grow with confidence, dignity and equal opportunity.
            </p>
            <p>
              We sincerely request your kind consideration and look forward to {companyShort}'s partnership in empowering
              Palawi's children.
            </p>
            <p>
              <b>POC:</b> {ORG.poc.name} {ORG.poc.phone}
            </p>
            <OrgSignatures secretaryOnly />
          </>
        );

      case 'requirements':
        return (
          <>
            <div className="letter-meta">
              <span />
              <span>Date: {formatShortDate(date)}</span>
            </div>
            {company && <ToBlock />}
            <h1>{heading || 'REQUIREMENTS LIST'}</h1>
            <table>
              <thead>
                <tr>
                  <th style={{ width: '8%' }}>Sr. No.</th>
                  <th>Name</th>
                  <th style={{ width: '16%' }}>Quantity</th>
                  {items.some((it) => it.amount) && <th style={{ width: '24%' }}>Tentative Price</th>}
                </tr>
              </thead>
              <tbody>
                {items.map((it, i) => (
                  <tr key={i}>
                    <td>{i + 1}</td>
                    <td>{it.particulars}</td>
                    <td>{it.qty}</td>
                    {items.some((x) => x.amount) && <td>{it.amount}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
            <OrgSignatures />
          </>
        );

      case 'capitalProject': {
        const costed = items.some((it) => parseAmount(it.amount) > 0);
        return (
          <>
            <div className="letter-meta">
              <span>Outward No: {outwardNo}</span>
              <span>Date: {formatShortDate(date)}</span>
            </div>
            <ToBlock />
            <p>
              <b>Subject: {subject}</b>
            </p>
            <p>Respected Sir/Madam,</p>
            <p>
              We are writing on behalf of Prabha Hira Pratishthan (Palawi Project), Pandharpur, Maharashtra, to request{' '}
              {companyShort}'s CSR partnership for <b>{projectTitle}</b>.
            </p>
            {body && (
              <>
                <p>
                  <b>Why this project is critical right now</b>
                </p>
                <p className="text-justify">{fillCompany(body, companyShort)}</p>
              </>
            )}
            <p>
              <b>Our credibility: 25 years of continuous grassroots work</b>
            </p>
            <p className="text-justify">
              Palawi has 25 years of proven experience in running residential, care-focused programmes for the most
              marginalised. Since 2001, we have built a holistic, human-centred model of care rooted in dignity, counselling,
              education, health support, protection, and long-term rehabilitation. This experience gives us the operational
              strength and sensitivity required to run this project safely and responsibly.
            </p>
            <p>
              <b>Project Summary: {projectTitle}</b>
            </p>
            <table>
              <thead>
                <tr>
                  <th style={{ width: '8%' }}>Sr.</th>
                  <th>Component</th>
                  {costed && <th className="num" style={{ width: '26%' }}>Estimated Cost (₹)</th>}
                </tr>
              </thead>
              <tbody>
                {items.map((it, i) => (
                  <tr key={i}>
                    <td>{i + 1}</td>
                    <td>{it.particulars}</td>
                    {costed && <td className="num">{parseAmount(it.amount) > 0 ? rupees(parseAmount(it.amount)) : '—'}</td>}
                  </tr>
                ))}
                {costed && (
                  <tr>
                    <td />
                    <td>
                      <b>Total</b>
                    </td>
                    <td className="num">
                      <b>{rupees(itemsTotal)}</b>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            {costed && <p>(Rupees {amountInWords(itemsTotal)} Only)</p>}
            <p>
              <b>CSR Support Request</b>
            </p>
            <p>We request CSR support towards this project. You may choose to support:</p>
            <ul>
              <li>Full sponsorship of the project, or</li>
              <li>Component-wise support (any of the components listed above), or</li>
              <li>Milestone-based funding as per the engineer's BOQ and timeline (detailed engineer's proposal attached).</li>
            </ul>
            <p>
              <b>Accountability &amp; Transparency</b>
            </p>
            <p className="text-justify">
              We will ensure proper documentation, utilisation reporting, photographs, engineer's certifications, and CSR
              impact updates at mutually agreed intervals. We welcome the {companyShort} team for site visits, progress
              reviews, and inauguration participation.
            </p>
            {pointList.length > 0 && (
              <>
                <p>
                  <b>Expected Outcomes (Impact)</b>
                </p>
                <ul>
                  {pointList.map((pt, i) => (
                    <li key={i}>{fillCompany(pt, companyShort)}</li>
                  ))}
                </ul>
              </>
            )}
            <p>With warm regards,</p>
            <OrgSignatures />
          </>
        );
      }

      case 'toyDrive': {
        const totalQty = items.reduce((sum, it) => sum + parseAmount(it.qty), 0);
        return (
          <>
            <div className="letter-meta">
              <span>Outward No: {outwardNo}</span>
              <span>Date: {formatLongDate(date)}</span>
            </div>
            <ToBlock />
            <p>
              <b>Subject: {subject}</b>
            </p>
            <p>Respected Sir/Madam,</p>
            <p>Warm greetings from Prabha Hira Pratishthan – Palawi Care Home.</p>
            <p className="text-justify">
              Every child deserves a childhood filled with laughter, curiosity, imagination and the happiness of play. For
              children growing up without parental care, even a simple toy can become a precious source of comfort,
              friendship and belonging. At Palawi, we provide a loving home to 150 orphaned and vulnerable children living
              with HIV. Along with nutritious food, medical care, education and emotional support, we strive to give every
              child the opportunity to experience the joys of a normal childhood.
            </p>
            <p className="text-justify">
              Toys are not merely objects of entertainment; they are important tools for learning, development and
              emotional well-being. A puzzle can teach patience and problem-solving, a game of cricket can build friendships
              and teamwork, and a robotics kit can inspire a teenager to imagine a future in science or engineering. With
              this vision, we sincerely invite {companyShort} to support our Educational and Developmental Toy Collection
              Initiative for children between 1 and 17 years of age.
            </p>
            <p>
              <b>Indicative Wish List</b>
            </p>
            <table>
              <thead>
                <tr>
                  <th style={{ width: '28%' }}>Age group</th>
                  <th>Suggested toys &amp; activities</th>
                  <th className="num" style={{ width: '12%' }}>Qty*</th>
                </tr>
              </thead>
              <tbody>
                {items.map((it, i) => (
                  <tr key={i}>
                    <td>{it.particulars}</td>
                    <td>{it.details}</td>
                    <td className="num">{it.qty}</td>
                  </tr>
                ))}
                {totalQty > 0 && (
                  <tr>
                    <td colSpan={2}>
                      <b>Total</b>
                    </td>
                    <td className="num">
                      <b>{totalQty}</b>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            <p className="text-[11px]">
              *Suggested sets / packs for planning, to be finalised with your CSR team after confirming the children's
              actual age distribution, interests and budget.
            </p>
            <p>
              <b>Quality and Safety</b>
            </p>
            <ul>
              <li>New, unused toys are strongly preferred, kept sealed and gift-ready with manufacturer instructions.</li>
              <li>Non-toxic, washable, durable products with authentic age and safety labels.</li>
              <li>
                No small detachable parts for under-3s; no accessible button batteries, loose magnets or sharp edges for any
                age.
              </li>
            </ul>
            <p>
              <b>Handover Process</b>
            </p>
            <ol>
              <li>Palawi shares a consolidated, anonymised age-wise requirement list.</li>
              <li>The CSR team / employees purchase or collect new toys using the agreed list.</li>
              <li>Items are inventoried, inspected and organised into personal gift bundles and a shared play library.</li>
              <li>Palawi shares acknowledgement, photographs and a short utilisation update with {companyShort}.</li>
            </ol>
            <p className="text-justify">
              For many children at Palawi, a thoughtfully selected toy carries a message beyond its material value:{' '}
              <i>You are remembered. You are valued. Your dreams matter.</i> Thank you for considering an opportunity to
              bring smiles, learning and hope into the lives of our children.
            </p>
            <p>With warm regards,</p>
            <OrgSignatures secretaryOnly />
          </>
        );
      }

      case 'appeal':
        return (
          <>
            <h1>Join Us in Transforming Lives at the Palawi Project</h1>
            <p className="text-center">
              <b>A Beacon of Hope for 150+ HIV Positive Orphan Children</b>
            </p>
            <p className="text-justify">
              At the Palawi Project, founded in 2001 by {ORG.president} and her daughter {ORG.secretary}, we stand at the
              forefront of one of society's most urgent challenges: providing care and support to children and people
              living with HIV/AIDS. Our 150 orphan HIV positive children are among the most vulnerable members of our
              society, and they urgently need your help.
            </p>
            <p className="text-justify">
              <b>Our mission</b> is to ensure every HIV positive orphan child and woman we care for has access to
              life-saving resources, education, health care, nutrition and, most importantly, a stigma-free, loving
              environment where they can thrive. Over the past 25 years, we have built a holistic model supporting the
              physical, emotional and psychological well-being of children, young adults and women aged 1 to 26 who have
              endured abandonment, abuse and discrimination.
            </p>
            <p>
              <b>We don't have any government support or grants.</b> We rely on the kindness of people like you to keep
              the Palawi project running.
            </p>
            <p>
              <b>Sponsor a child:</b> ₹{rupees(amount)} per month or ₹{rupees(amount * 12)} per year, covering two pairs of
              clothes, school uniforms, shoes, two daily meals, two daily breakfasts, quarterly trips, medical care,
              counselling and much more.
            </p>
            <p>
              <b>Ways to make a difference</b>
            </p>
            <ul>
              <li>
                <b>Palawi Sangopan Project:</b> housing, food, education and medical care for 150+ HIV positive children and
                women.
              </li>
              <li>
                <b>Palawi Dnyanmandir School:</b> a self-reliant school, without government funding, educating over 150
                children to break the cycle of poverty and stigma.
              </li>
              <li>
                <b>Skill Development &amp; Vocational Training:</b> job skills for young adults and women affected by HIV;
                70+ products such as quilts and purses are made at Palawi.
              </li>
            </ul>
            <p className="text-justify">
              Many of our children were found abandoned at railway stations, bus stops or deserted places. Together, we can
              change this narrative. Donate today and be the reason these children smile tomorrow.
            </p>
            <table>
              <tbody>
                <tr><td>Account Name</td><td>{ORG.trustName.toUpperCase()}</td></tr>
                <tr><td>Bank</td><td>{ORG.bankAppeal.name}</td></tr>
                <tr><td>Account No.</td><td>{ORG.bankAppeal.account}</td></tr>
                <tr><td>IFSC</td><td>{ORG.bankAppeal.ifsc}</td></tr>
                <tr><td>Branch</td><td>{ORG.bankAppeal.branch}</td></tr>
              </tbody>
            </table>
            <p className="text-[11px]">
              Donations are tax-exempt under Section 80G of the Income Tax Act, 1961 (80G No. {COMPLIANCE.reg80G.number}).
              PAN: {COMPLIANCE.pan.number}.
            </p>
            <OrgSignatures />
          </>
        );

      case 'mou':
        return (
          <>
            <h1>MEMORANDUM OF UNDERSTANDING (CSR)</h1>
            <p className="text-justify">
              This Memorandum of Understanding (MOU) is entered into on {formatLongDate(date)} at {place} between{' '}
              <b>{companyShort}</b>
              {address && <> ({address.split('\n').join(', ')})</>} (hereinafter "the Donor") and{' '}
              <b>{ORG.trustName} – Palawi Project</b>, Pandharpur, a public trust registered under the{' '}
              {COMPLIANCE.trust.act} (Reg. No. {COMPLIANCE.trust.number}), PAN {COMPLIANCE.pan.number}, CSR-1 Registration{' '}
              {COMPLIANCE.csr1.number} (hereinafter "the Implementing NGO").
            </p>
            <h2>1. Purpose</h2>
            <p className="text-justify">
              This MOU is entered into for implementation of the CSR project titled <b>"{projectTitle}"</b> in accordance
              with Schedule VII of the Companies Act, 2013.
            </p>
            <table>
              <tbody>
                <tr><td>Project period</td><td>{period}</td></tr>
                <tr><td>Location of the project</td><td>Palawi Project, Pandharpur, District Solapur, Maharashtra</td></tr>
                <tr><td>Donor contribution</td><td>Rs. {rupees(amount)} (Rupees {amountInWords(amount)} Only)</td></tr>
                <tr><td>Responsible for implementation &amp; reporting</td><td>{ORG.secretary}, Secretary</td></tr>
              </tbody>
            </table>
            <h2>2. The Donor declares and undertakes</h2>
            <ul>
              <li>To perform due diligence on the project specifications and verify the supporting documentation.</li>
              <li>
                To initiate disbursement after receiving the signed MOU along with the legal documents (cancelled cheque of
                the NGO's registered bank account, previous financial year's annual report, 12A, 80G and PAN card).
              </li>
            </ul>
            <h2>3. The Implementing NGO declares and undertakes</h2>
            <ul>
              <li>To use the contribution exclusively for the project and purpose stated above, maintaining proper records and documentation.</li>
              <li>To send a receipt stating the purpose of the donation within 7 days of receiving the funds.</li>
              <li>To issue the Form 10BE certificate as early as possible and to follow all applicable compliances.</li>
              <li>To submit a Utilisation Certificate (UC), certified and signed by a Chartered Accountant, within the agreed timeline.</li>
              <li>To submit periodic progress updates (if required) and a final impact report with outcomes, outputs and photographs of project activities.</li>
              <li>To permit the Donor's team or nominated members to visit the site, with 48 hours' prior intimation.</li>
              <li>To acknowledge {companyShort} in social media posts, impact reports and presentations related to the project, in a non-commercial and dignified manner.</li>
            </ul>
            <h2>4. Governing Law</h2>
            <p>This MOU shall be governed by the laws of India.</p>
            <div className="flex justify-between gap-8 mt-10">
              <div className="flex-1">
                <div className="font-bold">For {companyShort}</div>
                <div style={{ height: 50 }} />
                <div>Authorised Signatory</div>
                <div>Name &amp; Designation: ____________________</div>
                <div>Date: ____________________</div>
              </div>
              <div className="flex-1 text-right">
                <div className="font-bold">For {ORG.trustName}</div>
                <div style={{ height: 50 }} />
                <div>Authorised Signatory</div>
                <div>{ORG.secretary} (Secretary)</div>
                <div>
                  {place}, {formatShortDate(date)}
                </div>
              </div>
            </div>
          </>
        );

      case 'dueDiligence':
        return (
          <>
            <h1>Due Diligence Form of NGO</h1>
            {company && <p className="text-center">Submitted to: <b>{company}</b></p>}
            <h2>Basic Information</h2>
            <table>
              <thead>
                <tr>
                  <th style={{ width: '8%' }}>Sr.</th>
                  <th style={{ width: '38%' }}>Particulars</th>
                  <th>Remark</th>
                </tr>
              </thead>
              <tbody>
                <tr><td>1</td><td>Name of the NGO &amp; complete contact details</td><td>{ORG.trustName}, Pandharpur ({ORG.name}). {ORG.address}. Tel: {ORG.phone}, {ORG.poc.phone}; {ORG.email}; {ORG.website}</td></tr>
                <tr><td>2</td><td>Name of the founders</td><td>{ORG.president} and {ORG.secretary}</td></tr>
                <tr><td>3</td><td>Year of establishment</td><td>2001</td></tr>
                <tr><td>4</td><td>Main objective</td><td>Empowering vulnerable children, women and people affected by HIV/AIDS; vocational courses, access to education, enabling income generation and a life with dignity.</td></tr>
                <tr><td>5</td><td>Trust registration</td><td>{COMPLIANCE.trust.number}, dated {COMPLIANCE.trust.date}, under the {COMPLIANCE.trust.act} (copy attached)</td></tr>
                <tr><td>6</td><td>PAN / TAN</td><td>PAN {COMPLIANCE.pan.number} / TAN {COMPLIANCE.tan} (copy attached)</td></tr>
                <tr><td>7</td><td>12A registration</td><td>{COMPLIANCE.reg12A.number}, valid for {COMPLIANCE.reg12A.validity} (copy attached)</td></tr>
                <tr><td>8</td><td>80G approval</td><td>{COMPLIANCE.reg80G.number}, valid for {COMPLIANCE.reg80G.validity} (copy attached)</td></tr>
                <tr><td>9</td><td>CSR-1 registration</td><td>{COMPLIANCE.csr1.number}, dated {COMPLIANCE.csr1.date} (copy attached)</td></tr>
                <tr><td>10</td><td>Quality certification</td><td>{COMPLIANCE.iso.standard}, Certificate No. {COMPLIANCE.iso.number}, valid until {COMPLIANCE.iso.validUntil}</td></tr>
                <tr><td>11</td><td>Income tax returns / annual reports (last 2 years)</td><td>Attached copy</td></tr>
                <tr><td>12</td><td>Board of trustees</td><td>{TRUSTEES.map((t) => `${t.name} (${t.position})`).join(', ')}</td></tr>
                <tr><td>13</td><td>Companies supporting us under CSR</td><td>Seagate, IDBI Trusteeship Services Ltd, Burns &amp; McDonnell India, Mohatta Foundation and others</td></tr>
              </tbody>
            </table>
            <h2>A. Completed / Sustainable Projects</h2>
            <ol>
              <li><b>Palawi Sangopan Project</b> – housing, food, medical facilities and education for 150+ HIV positive children and women.</li>
              <li><b>Palawi Dnyanmandir School</b> – self-reliant school from pre-primary to Class 10, without government aid.</li>
              <li><b>Self-reliance Project</b> – stitching, farming, plumbing and craft work for children and women.</li>
              <li><b>Hirkani Project</b> – immediate or permanent care of victimised minors, mothers and distressed women.</li>
              <li><b>Palawi Apna Ghar</b> – home for destitute women and senior citizens, who also help as cooks, gardeners and caretakers.</li>
              <li><b>Palawi Sanjeevani Medical Care Unit</b> – 7-bed in-house unit supporting ART treatment, counselling and immunity-building care.</li>
            </ol>
            <h2>B. Pending Needs / Support Required</h2>
            <table>
              <thead>
                <tr>
                  <th style={{ width: '8%' }}>Sr.</th>
                  <th>Item</th>
                  <th style={{ width: '18%' }}>Nos.</th>
                </tr>
              </thead>
              <tbody>
                {items.map((it, i) => (
                  <tr key={i}>
                    <td>{i + 1}</td>
                    <td>{it.particulars}</td>
                    <td>{it.qty}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <h2>C. Projects for Collaboration</h2>
            <ol>
              <li>Palawi Care Home Project (150+ children)</li>
              <li>Palawi Sanjeevani Medical Care Unit (7-bed)</li>
              <li>Palawi Dnyanmandir School (primary and secondary)</li>
            </ol>
            {body && (
              <>
                <h2>D. Areas of Synergy</h2>
                <p className="text-justify">{fillCompany(body, companyShort)}</p>
              </>
            )}
            <OrgSignatures />
          </>
        );

      case 'utilisation': {
        const others = items.filter((it) => it.particulars || it.amount);
        const othersTotal = others.reduce((s, it) => s + parseAmount(it.amount), 0);
        return (
          <>
            <ToBlock />
            <p>
              <b>Sub.: Certificate for Utilization of Funds</b>
            </p>
            <p>Respected Sir,</p>
            <p>
              With respect to the contribution of funds by your Company towards Corporate Social Responsibility (CSR)
              Activities, we hereby state and confirm that:
            </p>
            <ol>
              <li>
                We are a public trust registered under the Bombay Public Trust Act 1950, bearing registration number
                E772/SOLAPUR, having its registered office at {ORG.registeredOffice}. The certified copies of the
                constitutional documents along with the Registration certificates are enclosed.
              </li>
              <li>
                We, PRABHA HIRA PRATISHTHAN, are formed for and engaged in the Activities that are covered under Section 135
                of the Companies Act, 2013 (Act) read with The Companies (Corporate Social Responsibility Policy) Amendment
                Rules, 2021 and Schedule VII under the Act.
              </li>
              <li>
                We have an established track record of at least three years in undertaking CSR activities specified in the
                Act read with The Companies (Corporate Social Responsibility Policy) Rules, 2014 and Schedule VII of the Act.
              </li>
              <li>
                We are registered with the Ministry of Corporate Affairs (MCA) under Rule 4(2) of the Companies (Corporate
                Social Responsibility Policy) Amendment Rules, 2021 for undertaking CSR activities and our unique CSR
                Registration number is {ORG.csrReg}.
              </li>
              <li>
                The funds contributed by your Company towards CSR are deployed in respect of CSR Activities as specified in
                the Companies Act, 2013 (Act) read with the Companies (Corporate Social Responsibility Policy) Amendment
                Rules, 2021 and these CSR Activities are carried out in Maharashtra, India.
              </li>
              <li>
                We will only carry out the objects mentioned in the Trust Deed of PRABHA HIRA PRATISHTHAN openly and
                honestly, guided by high ethical standards in accordance with all the applicable legislations, with funds
                derived from legitimate sources.
              </li>
              <li>
                We further undertake to provide implementation/status reports of the CSR projects or programmes, manner of
                execution, modalities of utilization of funds and implementation schedules to your Company from time to
                time, limited to the CSR fund disbursed by your Company.
              </li>
              <li>
                We undertake to extend our full co-operation to the representatives (including agencies, auditors, etc.) of
                the Company during their visit to our premises for monitoring the implementation of the CSR projects or
                programmes, limited to the CSR fund disbursed by your Company; and
              </li>
              <li>We are not associated with any Political Party.</li>
            </ol>
            <p>Details of Project for which contribution is obtained are as hereunder:</p>
            <table>
              <thead>
                <tr>
                  <th>Description</th>
                  <th className="num">Amount (In INR)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Total Cost of CSR Project</td>
                  <td className="num">Rs {rupees(amount + othersTotal)}</td>
                </tr>
                <tr>
                  <td>Contribution as obtained from {companyShort}</td>
                  <td className="num">Rs {rupees(amount)}</td>
                </tr>
                <tr>
                  <td>Contribution as obtained from other contributors</td>
                  <td className="num">{othersTotal ? `Rs ${rupees(othersTotal)}` : 'NIL'}</td>
                </tr>
              </tbody>
            </table>
            <table>
              <thead>
                <tr>
                  <th>Name of contributors</th>
                  <th className="num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {others.length === 0 ? (
                  <tr>
                    <td>NIL</td>
                    <td className="num">Rs NIL /-</td>
                  </tr>
                ) : (
                  others.map((it, i) => (
                    <tr key={i}>
                      <td>{it.particulars}</td>
                      <td className="num">Rs {rupees(parseAmount(it.amount))}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            <p>
              We the undersigned are authorized and have satisfied ourselves that the conditions on which the funds were
              sanctioned have been duly fulfilled and that we have exercised thorough verification to see that the funds
              were actually utilized for the activity for which they were sanctioned. Further, NIL unspent balance is
              available in the account of the said project.
            </p>
            <p>Thanking you,</p>
            <p>Yours truly,</p>
            <p>For {ORG.trustName}</p>
            <div style={{ height: 50 }} />
            <div>Name: {ORG.secretary.toUpperCase()}</div>
            <div>Designation: SECRETARY</div>
            <div className="mt-3">Date: {formatShortDate(date)}</div>
            <div>Place: {place}</div>
          </>
        );
      }

      case 'thankYou':
        return (
          <>
            <div className="letter-meta">
              <span />
              <span>Date: {formatShortDate(date)}</span>
            </div>
            <ToBlock />
            <p>
              <b>Subject: {subject}</b>
            </p>
            <p>Dear Sir/Madam,</p>
            <p>Greetings from Palawi!</p>
            <p>
              We hope this message finds you in the best of health and spirits. We are a grassroots organisation based in
              Pandharpur, Solapur District of Maharashtra since 2001, dedicated to providing care and support to
              HIV-positive orphaned children, underprivileged students, and vulnerable members of society. At our
              educational facility, over 107 HIV-positive children and more than 20 underprivileged children from nearby
              villages receive quality education and support.
            </p>
            {body && <p>{fillCompany(body, companyShort)}</p>}
            <p>
              Your contribution will not only fulfil an immediate need but will also make a lasting impact on the lives of
              these children by giving them an opportunity to dream big and work towards a better future.
            </p>
            <p>
              We warmly invite you to visit our organisation &amp; school and witness the difference your support makes in
              the lives of our children. Please feel free to reach out to us at any time.
            </p>
            <p>Warm regards,</p>
            <OrgSignatures secretaryOnly />
          </>
        );

      case 'declaration':
        return (
          <>
            <div className="letter-meta">
              <span />
              <span>Date: {formatShortDate(date)}</span>
            </div>
            <h1>DECLARATION</h1>
            <p>
              We hereby declare that Prabha Hira Pratishthan (Reg. No. {ORG.regNo}, PAN {ORG.pan}) is a non-political
              organization and does not undertake, support, or participate in any political activities, directly or
              indirectly.
            </p>
            <OrgSignatures secretaryOnly />
          </>
        );
    }
  };

  /* --------------------------------- Layout --------------------------------- */
  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Form */}
      <div className="xl:col-span-4 bg-white border border-slate-200 p-5 shadow-xs space-y-3.5 text-xs h-fit">
        <div>
          <label className={labelCls}>{tr('Document Format', 'दस्तऐवजाचा नमुना')}</label>
          <select value={formatId} onChange={(e) => selectFormat(e.target.value as FormatId)} className={inputCls}>
            {FORMATS.map((f) => (
              <option key={f.id} value={f.id}>
                {language === 'mr' ? f.mr : f.en}
              </option>
            ))}
          </select>
          <p className="text-[11px] text-slate-500 mt-1.5">{language === 'mr' ? fmt.hint.mr : fmt.hint.en}</p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {has('outwardNo') ? (
            <div>
              <label className={labelCls}>{tr('Outward No.', 'जावक क्र.')}</label>
              <input value={outwardNo} onChange={(e) => setOutwardNo(e.target.value)} className={inputCls} />
            </div>
          ) : (
            <div />
          )}
          <div>
            <label className={labelCls}>{tr('Date', 'दिनांक')}</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
          </div>
        </div>

        {has('recipient') && (
          <>
            <div>
              <label className={labelCls}>{tr('Company / Organisation', 'कंपनी / संस्था')}</label>
              <input value={company} onChange={(e) => setCompany(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>{tr('Contact Person & Designation (optional)', 'संपर्क व्यक्ती व पद (ऐच्छिक)')}</label>
              <input
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder={tr('e.g. Miss. Shital Jadhav, Manager - ESG', 'उदा. कु. शीतल जाधव, व्यवस्थापक - ESG')}
                className={inputCls}
              />
            </div>
          </>
        )}

        {(has('address') || has('recipient')) && (
          <div>
            <label className={labelCls}>{tr('Address (one line per row)', 'पत्ता (प्रत्येक ओळ स्वतंत्र)')}</label>
            <textarea rows={3} value={address} onChange={(e) => setAddress(e.target.value)} className={inputCls} />
          </div>
        )}

        {has('subject') && (
          <div>
            <label className={labelCls}>{tr('Subject', 'विषय')}</label>
            <textarea rows={2} value={subject} onChange={(e) => setSubject(e.target.value)} className={inputCls} />
          </div>
        )}

        {has('projectTitle') && (
          <div>
            <label className={labelCls}>{tr('Project Title', 'प्रकल्पाचे नाव')}</label>
            <input value={projectTitle} onChange={(e) => setProjectTitle(e.target.value)} className={inputCls} />
          </div>
        )}

        {has('heading') && (
          <div>
            <label className={labelCls}>{tr('List Heading', 'यादीचे शीर्षक')}</label>
            <input
              value={heading}
              onChange={(e) => setHeading(e.target.value)}
              placeholder="REQUIREMENTS LIST / MONTHLY REQUIREMENTS LIST"
              className={inputCls}
            />
          </div>
        )}

        {has('amount') && (
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={labelCls}>
                {formatId === 'appeal'
                  ? tr('Child sponsorship per month (₹)', 'दरमहा बाल प्रायोजकत्व (₹)')
                  : formatId === 'mou'
                  ? tr('Contribution amount (₹)', 'योगदान रक्कम (₹)')
                  : tr('Contribution Received (₹)', 'प्राप्त योगदान (₹)')}
              </label>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                className={`${inputCls} font-mono font-bold`}
              />
            </div>
            {formatId !== 'appeal' && (
              <div>
                <label className={labelCls}>{tr('Place', 'ठिकाण')}</label>
                <input value={place} onChange={(e) => setPlace(e.target.value)} className={inputCls} />
              </div>
            )}
          </div>
        )}

        {has('period') && (
          <div>
            <label className={labelCls}>{tr('Project period', 'प्रकल्प कालावधी')}</label>
            <input
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              placeholder={tr('e.g. April 2026 to March 2027', 'उदा. एप्रिल २०२६ ते मार्च २०२७')}
              className={inputCls}
            />
          </div>
        )}

        {has('body') && (
          <div>
            <label className={labelCls}>
              {formatId === 'thankYou'
                ? tr('What was donated & its use', 'काय देणगी दिली व तिचा उपयोग')
                : formatId === 'capitalProject'
                ? tr('Why the project is needed now', 'प्रकल्प आता का आवश्यक आहे')
                : formatId === 'dueDiligence'
                ? tr('Areas of synergy with the company', 'कंपनीसोबत सहकार्याची क्षेत्रे')
                : tr('Need / background paragraph', 'गरज / पार्श्वभूमी परिच्छेद')}
            </label>
            <textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} className={inputCls} />
            <p className="text-[10px] text-slate-400 mt-1">{tr('{company} is replaced with the company name.', '{company} च्या जागी कंपनीचे नाव येईल.')}</p>
          </div>
        )}

        {has('items') && fmt.itemLabels && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-slate-700 font-bold">
                {formatId === 'utilisation'
                  ? tr('Other contributors (leave empty for NIL)', 'इतर योगदानकर्ते (नसल्यास रिकामे ठेवा)')
                  : tr('Line items', 'बाबी')}
              </label>
              <button
                type="button"
                onClick={() => setItems([...items, item('')])}
                className="text-[#039583] font-bold flex items-center gap-1 hover:underline"
              >
                <Plus className="w-3.5 h-3.5" />
                {tr('Add', 'जोडा')}
              </button>
            </div>
            {items.map((it, i) => (
              <div key={i} className="p-2.5 bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="flex gap-1.5">
                  <input
                    value={it.particulars}
                    onChange={(e) => updateItem(i, { particulars: e.target.value })}
                    placeholder={fmt.itemLabels!.particulars}
                    className="flex-1 bg-white border border-slate-200 p-1.5 focus:outline-none focus:border-[#039583]"
                  />
                  <button
                    type="button"
                    onClick={() => setItems(items.filter((_, j) => j !== i))}
                    className="text-slate-400 hover:text-red-600 px-1"
                    title={tr('Remove', 'काढा')}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                {fmt.itemLabels!.details !== undefined && (
                  <textarea
                    rows={2}
                    value={it.details}
                    onChange={(e) => updateItem(i, { details: e.target.value })}
                    placeholder={fmt.itemLabels!.details}
                    className="w-full bg-white border border-slate-200 p-1.5 focus:outline-none focus:border-[#039583]"
                  />
                )}
                {(fmt.itemLabels!.qty !== undefined || fmt.itemLabels!.amount !== undefined) && (
                  <div className="flex gap-1.5">
                    {fmt.itemLabels!.qty !== undefined && (
                      <input
                        value={it.qty}
                        onChange={(e) => updateItem(i, { qty: e.target.value })}
                        placeholder={fmt.itemLabels!.qty}
                        className="flex-1 bg-white border border-slate-200 p-1.5 focus:outline-none focus:border-[#039583]"
                      />
                    )}
                    {fmt.itemLabels!.amount !== undefined && (
                      <input
                        value={it.amount}
                        onChange={(e) => updateItem(i, { amount: e.target.value })}
                        placeholder={fmt.itemLabels!.amount}
                        className="flex-1 bg-white border border-slate-200 p-1.5 font-mono focus:outline-none focus:border-[#039583]"
                      />
                    )}
                  </div>
                )}
              </div>
            ))}
            {(formatId === 'covering' || (formatId === 'capitalProject' && itemsTotal > 0)) && (
              <p className="text-right font-bold text-[#023b77]">
                {tr('Total', 'एकूण')}: ₹{rupees(itemsTotal)}
              </p>
            )}
          </div>
        )}

        {has('points') && (
          <div>
            <label className={labelCls}>
              {formatId === 'capitalProject'
                ? tr('Expected outcomes (one per line)', 'अपेक्षित परिणाम (प्रत्येक ओळीत एक)')
                : tr('Purpose & expected impact (one per line)', 'उद्देश व अपेक्षित परिणाम (प्रत्येक ओळीत एक)')}
            </label>
            <textarea rows={5} value={points} onChange={(e) => setPoints(e.target.value)} className={inputCls} />
          </div>
        )}

        <button
          type="button"
          onClick={() => selectFormat(formatId)}
          className="text-[11px] text-slate-500 hover:text-slate-800 underline"
        >
          {tr('Reset this format to its sample text', 'हा नमुना मूळ मजकुरावर आणा')}
        </button>
      </div>

      {/* Preview */}
      <div className="xl:col-span-8 bg-white border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 gap-2 text-xs">
          <span className="font-bold text-slate-900">{language === 'mr' ? fmt.mr : fmt.en}</span>
          <div className="flex items-center gap-2">
            <button
              onClick={handleCopy}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center gap-1.5 transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? tr('Copied!', 'कॉपी झाले!') : tr('Copy Text', 'मजकूर कॉपी करा')}</span>
            </button>
            <button
              onClick={() => printDocument(fileName)}
              className="px-3 py-1.5 bg-[#039583] hover:bg-[#039583]/90 text-white font-bold flex items-center gap-1.5 transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{tr('Print / PDF', 'प्रिंट / PDF')}</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto bg-slate-100 p-4">
          <div id="palawi-format-doc" className="letter-sheet print-area">
            <OrgLetterhead />
            {renderDocument()}
          </div>
        </div>
      </div>
    </div>
  );
};
