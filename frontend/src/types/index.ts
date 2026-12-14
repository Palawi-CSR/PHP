/**
 * Core Data Types for CSR & Donor Management Platform
 */

export type UserRole = 'Super Admin' | 'Admin' | 'CSR Admin';

export interface User {
  id: string;
  name: string; // "Admin"
  email: string;
  role: UserRole;
  organization: string;
  createdAt: string;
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
export type DocumentSection = 'legal' | 'proposals' | 'head_office' | 'sanjeevani' | 'registers';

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
  activePipelineValue: number;
  proposalsInReview: number;
  whatsappDeliveryRate: number;
  pendingTasksCount: number;
  inventoryUnitsDispatched: number;
}
