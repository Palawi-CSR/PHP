/**
 * Core Data Types for CSR & Donor Management Platform
 */

export type UserRole = 'Admin' | 'Employee';

/** A PHP Office sign-in account. */
export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  createdAt?: string;
  lastLoginAt?: string | null;
}

export type CSRStatus = 'Prospective' | 'Contacted' | 'Proposal Submitted' | 'Eligible' | 'Pledged' | 'Partnered' | 'Closed';
export type CSRPriority = 'High' | 'Medium' | 'Low';
export type FocusArea = 'Education' | 'Environmental Sustainability' | 'Healthcare & Sanitation' | 'Skill Development' | 'Rural Infrastructure' | 'Disaster Relief' | 'Women Empowerment';

export interface CSRPartner {
  id: string;
  companyName: string;
  sector: string;
  annualCsrBudget: number; // in USD
  maxGrantAmount: number;
  focusAreas: FocusArea[];
  eligibilityNotes: string;
  priority: CSRPriority;
  status: CSRStatus;
  sourceLink: string;
  primaryContactName: string;
  primaryContactEmail: string;
  primaryContactPhone: string; // Used for WhatsApp outreach
  nextStep: string;
  nextStepDueDate: string;
  matchScore: number; // 0 - 100
  updatedAt: string;
}

export type PipelineStage = 'Prospecting' | 'Initial Contact' | 'Meeting Scheduled' | 'Proposal Submitted' | 'Pledged' | 'Funded' | 'Declined';

export interface DonorPipelineItem {
  id: string;
  donorId: string;
  donorName: string;
  csrPartnerId?: string;
  title: string; // e.g. "Clean Water CSR Grant 2026"
  stage: PipelineStage;
  targetAmount: number;
  committedAmount: number;
  probability: number; // %
  assignedOfficer: string;
  expectedClosureDate: string;
  lastInteractionDate: string;
  nextAction: string;
  nextActionDueDate: string;
}

export type InteractionType = 'WhatsApp' | 'Email' | 'Phone Call' | 'In-Person Meeting' | 'Proposal Delivery';

export interface InteractionHistory {
  id: string;
  donorId: string;
  donorName: string;
  type: InteractionType;
  summary: string;
  details: string;
  loggedBy: string;
  date: string;
  outcome?: string;
  whatsappMessageId?: string;
  attachments?: string[];
}

export type DonorType = 'Corporate CSR' | 'Private Foundation' | 'HNWI' | 'Government Grant';
export type ComplianceStatus = 'Verified (12A/80G)' | 'Pending Verification' | 'FCRA Approved' | 'Requires Review';

export interface DonorRecord {
  id: string;
  name: string;
  type: DonorType;
  taxId: string;
  complianceStatus: ComplianceStatus;
  primaryContact: {
    name: string;
    designation: string;
    email: string;
    phone: string;
  };
  totalContributed: number;
  activeCommitmentsCount: number;
  preferredProjects: string[];
  relationshipHealth: 'Excellent' | 'Good' | 'Needs Attention' | 'At Risk';
  address: string;
  joinedDate: string;
  notes: string;
}

export interface Contribution {
  id: string;
  donorId: string;
  donorName: string;
  amount: number;
  currency: string;
  date: string;
  projectName: string;
  receiptNumber: string;
  paymentMethod: string;
  status: 'Received' | 'Pending Bank Clearance' | 'Pledged';
  taxCertificateIssued: boolean;
}

export interface InventoryItem {
  id: string;
  itemName: string;
  category: 'Educational Kits' | 'Medical Supplies' | 'Solar Power Units' | 'Food Packages' | 'Sanitation Kits';
  quantityInStock: number;
  allocatedProject: string;
  unitValue: number;
  lastUpdated: string;
  status: 'In Stock' | 'Low Stock' | 'Fully Dispatched';
}

export interface OperationalTask {
  id: string;
  title: string;
  category: 'CSR Proposal' | 'Donor Follow-Up' | 'Compliance Audit' | 'Impact Report' | 'WhatsApp Outreach';
  priority: 'Urgent' | 'Normal' | 'Low';
  assignedTo: string;
  dueDate: string;
  completed: boolean;
  donorName?: string;
}

export interface WhatsAppMessage {
  id: string;
  toPhone: string;
  toName: string;
  donorId?: string;
  direction: 'outbound' | 'inbound';
  messageType: 'text' | 'template' | 'interactive' | 'document';
  content: string;
  templateName?: string;
  status: 'queued' | 'sent' | 'delivered' | 'read' | 'failed';
  timestamp: string;
  aiGenerated?: boolean;
}

export interface WhatsAppTemplate {
  id: string;
  name: string;
  category: 'CSR_PROPOSAL' | 'MEETING_REMINDER' | 'GRANT_ACKNOWLEDGEMENT' | 'IMPACT_REPORT';
  language: string;
  headerText?: string;
  bodyText: string;
  buttons?: string[];
  status: 'APPROVED' | 'PENDING' | 'REJECTED';
}

/** A funder impact report (e.g. Give.do half-yearly / annual). */
export interface ImpactReport {
  id: string;
  title: string;
  funder: string;
  reportType: string;
  campaign: string;
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  financialYear: string;
  amountDisbursed: number | null;
  childrenSupported: number;
  summary: string;
  highlights: string[];
  activities: { title: string; text: string }[];
  outputs: { value: string | null; label: string }[];
  stories: { title: string; nameChanged: boolean | null; paragraphs: string[] }[];
  notes: string[];
  sourceFiles: string[];
  /** Built in PHP Office from the tools' figures (not typed in from a funder's file). */
  builtInApp?: boolean;
}

/** One figure for an impact report, counted from a tool's records. */
export interface ImpactFigure {
  key: string;
  value: number | null;
  unit: string; // '' (a count), '%' (after the value) or '₹' (before it)
  label: string;
  labelMr: string;
}

/** The figures one tool (school, medical, gate register, SRP, inventory) gives for a report period. */
export interface ImpactFigureSource {
  id: string;
  name: string;
  nameMr: string;
  figures: ImpactFigure[];
  notes: { en: string; mr: string }[];
}

/** What is sent to save a report built in PHP Office. */
export interface ImpactReportInput {
  title: string;
  funder: string;
  reportType: string;
  campaign: string;
  periodStart: string;
  periodEnd: string;
  amountDisbursed: number | null;
  childrenSupported: number;
  summary: string;
  highlights: string[];
  activities: { title: string; text: string }[];
  outputs: { value: string | null; label: string }[];
  stories: { title: string; nameChanged: boolean | null; paragraphs: string[] }[];
}

/** A donation receipt saved in the receipt register. */
export interface DonationReceipt {
  id: string;
  fy: string; // "26-27"
  receiptNo: number;
  fileName: string; // "Receipt PHP 26-27-776"
  status: 'issued' | 'cancelled';
  cancelReason?: string;
  receiptDate: string;
  donorName: string;
  address: string;
  pan: string;
  mobile: string;
  email: string;
  donationType: 'monetary' | 'inkind';
  amount: number;
  inKindDetails: string;
  paymentMode: string;
  txnRef: string;
  donationDate: string;
  remark: string;
  include80G: boolean;
  createdAt: string;
}

export type DonationReceiptInput = Omit<DonationReceipt, 'id' | 'fy' | 'receiptNo' | 'fileName' | 'status' | 'cancelReason' | 'createdAt'> & {
  receiptNo?: number | null;
};

export interface ReceiptSummary {
  fy: string;
  count: number;
  total: number;
  donorCount: number;
  nextReceiptNo: number;
}

/** A file in the document library (legal certificates, proposals, head office registers). */
// Scanned registers are served by the Gate Register tool.
export type DocumentSection = 'legal' | 'proposals';

export interface LibraryDocument {
  id: string;
  section: DocumentSection;
  category: string;
  title: string;
  titleMr?: string;
  fileName: string;
  folder?: string;
  format: string; // PDF, DOCX, PPTX ...
  contentType: string;
  size: number;
  restricted: boolean;
  hasFile: boolean; // false for typed-only registers (no scan)
  url: string | null;
  entryCount: number; // typed-in rows, loaded with api.getDocumentEntries
  order?: number;
  period?: string; // registers: date range covered
  // Legal certificates
  number?: string;
  issuedOn?: string;
  validUntil?: string;
  authority?: string;
  note?: string;
}

export interface RegisterTable {
  title?: string;
  titleMr?: string;
  note?: string;
  columns: { key: string; en: string; mr: string; type?: string }[];
  rows: Record<string, string | number | null>[];
}

export interface RegisterEntries {
  note?: string;
  tables: RegisterTable[];
}

export interface SystemMetric {
  totalCsrPartners: number;
  totalDonors: number;
  totalFundsRaised: number;
  contributionsCount: number;
  activePipelineValue: number;
  proposalsInReview: number;
  whatsappDeliveryRate: number | null; // null when no messages were sent
  pendingTasksCount: number;
}

// ---- Donations (imported from CharityERP exports, plus PHP Office receipts) ----

export interface DonationTotal {
  amount: number;
  count: number;
}

export interface DonationSummary {
  date: string; // YYYY-MM-DD
  fy: string; // "26-27"
  today: DonationTotal;
  month: DonationTotal;
  year: DonationTotal;
  monthly: { month: string; amount: number; count: number; newDonors: number }[]; // month: "2026-12"
  donorCount: number;
  centres: string[];
  lastDonation: string | null;
  importedDonations: number;
}

export interface Donation {
  id: string;
  source: 'charityerp' | 'receipt';
  donorKey: string;
  donorName: string;
  date: string; // YYYY-MM-DD
  amount: number;
  mode: string;
  cause: string;
  centre: string;
  drid?: string;
  receiptNo?: string;
  bank?: string;
  txnRef?: string;
  status?: string;
  remark?: string;
  mobile?: string;
  pan?: string;
}

export interface DonationSearchResult {
  total: number;
  amount: number;
  rows: Donation[];
  limit: number;
}

export interface DonationOptions {
  causes: string[];
  modes: string[];
  centres: string[];
  statuses: string[];
}

export interface DonationSplit {
  name: string;
  amount: number;
  count: number;
  percent: number;
}

export interface DonationReport {
  from: string;
  to: string;
  total: number;
  count: number;
  average: number;
  byCause: DonationSplit[];
  byMode: DonationSplit[];
  byCentre: DonationSplit[];
}

export interface DonorSummary {
  key: string;
  name: string;
  donorId: string;
  type: string;
  dob: string;
  mobile: string;
  email: string;
  pan: string;
  city: string;
  donations: number;
  amount: number;
  lastDonation: string | null;
}

export interface DonorBirthday extends DonorSummary {
  birthday: string; // YYYY-MM-DD
  turns: number;
}

export interface DonorBirthdays {
  date: string;
  withDob: number;
  today: DonorBirthday[];
  next7: DonorBirthday[];
  next30: DonorBirthday[];
  range: DonorBirthday[];
}

export interface DuplicateDonorGroup {
  match: string;
  donors: DonorSummary[];
}

export interface DonationImportResult {
  file: string;
  columns: string[];
  ignoredColumns: string[];
  donorsAdded: number;
  donorsUpdated: number;
  donationsAdded: number;
  donationsUpdated: number;
  rowsSkipped: number;
  hasDonationDates: boolean;
}

/** A top-bar notification: a payment received at the gate (written by the Gate Register tool). */
export interface CsrNotification {
  id: string;
  type: 'gate_payment' | string;
  title: string;
  message: string;
  amount?: number;
  visitorName?: string;
  mobileNo?: string;
  registrationId?: string;
  date?: string; // gate register date, e.g. "26-Dec-26"
  note?: string;
  isRead: boolean;
  createdAt: string;
}

