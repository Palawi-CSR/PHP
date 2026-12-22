import { CSRPartner, DonorRecord, DonorPipelineItem, InteractionHistory, Contribution, InventoryItem, OperationalTask, WhatsAppMessage, WhatsAppTemplate, SystemMetric, RegisterEntries, DocumentSection, LibraryDocument, DonationReceipt, DonationReceiptInput, ReceiptSummary, ImpactReport, DonationSummary, DonationSearchResult, DonationOptions, DonationReport, DonorBirthdays, DuplicateDonorGroup, DonationImportResult } from '../types';

// Empty in development: Vite proxies /api to the FastAPI server (see vite.config.ts).
// Set VITE_API_BASE_URL (e.g. https://api.example.org) when the API lives on another origin.
export const API_BASE_URL: string = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

const errorDetail = async (res: Response, fallback: string) => {
  try {
    const body = await res.json();
    if (typeof body?.detail === 'string') return body.detail;
  } catch {
    // Not JSON.
  }
  return `${fallback} (${res.status})`;
};

// Large files are fetched in ranges of this size: one response must stay under Vercel's 4.5 MB limit.
const DOWNLOAD_CHUNK_BYTES = 4 * 1024 * 1024;

export const api = {
  // Auth
  async login(email: string) {
    const res = await fetch(API_BASE_URL + '/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    if (!res.ok) throw new Error(await errorDetail(res, 'The server could not complete the request'));
    return res.json();
  },

  async getMe() {
    const res = await fetch(API_BASE_URL + '/api/v1/auth/me');
    if (!res.ok) throw new Error(await errorDetail(res, 'The server could not complete the request'));
    return res.json();
  },

  // Funder impact reports
  async getImpactReports() {
    const res = await fetch(API_BASE_URL + '/api/v1/impact-reports');
    if (!res.ok) throw new Error(await errorDetail(res, 'Could not load impact reports'));
    return (await res.json()) as ImpactReport[];
  },

  // Donation receipt register
  async getReceipts(params?: { fy?: string; search?: string }) {
    const query = new URLSearchParams();
    if (params?.fy) query.set('fy', params.fy);
    if (params?.search) query.set('search', params.search);
    const res = await fetch(`${API_BASE_URL}/api/v1/receipts?${query.toString()}`);
    if (!res.ok) throw new Error(await errorDetail(res, 'Could not load receipts'));
    return (await res.json()) as DonationReceipt[];
  },

  async getReceiptSummary(fy?: string) {
    const res = await fetch(`${API_BASE_URL}/api/v1/receipts/summary${fy ? `?fy=${fy}` : ''}`);
    if (!res.ok) throw new Error(await errorDetail(res, 'Could not load the receipt summary'));
    return (await res.json()) as ReceiptSummary;
  },

  async createReceipt(receipt: DonationReceiptInput) {
    const res = await fetch(API_BASE_URL + '/api/v1/receipts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(receipt),
    });
    if (!res.ok) throw new Error(await errorDetail(res, 'Could not save the receipt'));
    return (await res.json()) as DonationReceipt;
  },

  async updateReceipt(id: string, changes: Partial<DonationReceiptInput> & { status?: 'issued' | 'cancelled'; cancelReason?: string }) {
    const res = await fetch(`${API_BASE_URL}/api/v1/receipts/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(changes),
    });
    if (!res.ok) throw new Error(await errorDetail(res, 'Could not update the receipt'));
    return (await res.json()) as DonationReceipt;
  },

  // Document library (legal certificates, proposals)
  async getDocuments(section: DocumentSection) {
    const res = await fetch(`${API_BASE_URL}/api/v1/documents?section=${section}`);
    if (!res.ok) throw new Error(await errorDetail(res, 'Could not load documents'));
    return (await res.json()) as LibraryDocument[];
  },

  /** Typed-in entries of a scanned register (same access rules as the document). */
  async getDocumentEntries(docId: string) {
    const res = await fetch(`${API_BASE_URL}/api/v1/documents/${encodeURIComponent(docId)}/entries`);
    if (!res.ok) throw new Error(await errorDetail(res, 'Could not load the entries'));
    return (await res.json()) as RegisterEntries;
  },

  /** Downloads a document in ranges and returns it as a Blob. */
  async fetchDocumentFile(doc: LibraryDocument, onProgress?: (fraction: number) => void) {
    const parts: Blob[] = [];
    let received = 0;
    while (received < doc.size) {
      const end = Math.min(received + DOWNLOAD_CHUNK_BYTES, doc.size) - 1;
      if (!doc.url) throw new Error('This register has no scanned file');
      const res = await fetch(API_BASE_URL + doc.url, { headers: { Range: `bytes=${received}-${end}` } });
      if (!res.ok) throw new Error(await errorDetail(res, 'Download failed'));
      const part = await res.blob();
      if (res.status === 200) {
        // The server sent the whole file in one response.
        parts.splice(0, parts.length, part);
        break;
      }
      if (part.size === 0) throw new Error('Download stopped early');
      parts.push(part);
      received += part.size;
      onProgress?.(received / doc.size);
    }
    onProgress?.(1);
    return new Blob(parts, { type: doc.contentType });
  },

  // CSR Database
  async getCsrPartners(params?: { search?: string; priority?: string; status?: string; focusArea?: string }) {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.priority) query.set('priority', params.priority);
    if (params?.status) query.set('status', params.status);
    if (params?.focusArea) query.set('focusArea', params.focusArea);

    const res = await fetch(`${API_BASE_URL}/api/v1/csr-partners?${query.toString()}`);
    if (!res.ok) throw new Error(await errorDetail(res, 'The server could not complete the request'));
    return (await res.json()) as CSRPartner[];
  },

  async addCsrPartner(partner: Partial<CSRPartner>) {
    const res = await fetch(API_BASE_URL + '/api/v1/csr-partners', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(partner),
    });
    if (!res.ok) throw new Error(await errorDetail(res, 'The server could not complete the request'));
    return (await res.json()) as CSRPartner;
  },

  async updateCsrPartner(id: string, updates: Partial<CSRPartner>) {
    const res = await fetch(`${API_BASE_URL}/api/v1/csr-partners/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    if (!res.ok) throw new Error(await errorDetail(res, 'The server could not complete the request'));
    return (await res.json()) as CSRPartner;
  },

  async deleteCsrPartner(id: string) {
    const res = await fetch(`${API_BASE_URL}/api/v1/csr-partners/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error(await errorDetail(res, 'The server could not complete the request'));
    return res.json();
  },

  // Donor Records
  async getDonors() {
    const res = await fetch(API_BASE_URL + '/api/v1/donors');
    if (!res.ok) throw new Error(await errorDetail(res, 'The server could not complete the request'));
    return (await res.json()) as DonorRecord[];
  },

  async addDonor(donor: Partial<DonorRecord>) {
    const res = await fetch(API_BASE_URL + '/api/v1/donors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(donor),
    });
    if (!res.ok) throw new Error(await errorDetail(res, 'The server could not complete the request'));
    return (await res.json()) as DonorRecord;
  },

  // Pipeline
  async getPipeline() {
    const res = await fetch(API_BASE_URL + '/api/v1/pipeline');
    if (!res.ok) throw new Error(await errorDetail(res, 'The server could not complete the request'));
    return (await res.json()) as DonorPipelineItem[];
  },

  async addPipelineItem(item: Partial<DonorPipelineItem>) {
    const res = await fetch(API_BASE_URL + '/api/v1/pipeline', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(item),
    });
    if (!res.ok) throw new Error(await errorDetail(res, 'The server could not complete the request'));
    return (await res.json()) as DonorPipelineItem;
  },

  async updatePipelineItem(id: string, updates: Partial<DonorPipelineItem>) {
    const res = await fetch(`${API_BASE_URL}/api/v1/pipeline/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    if (!res.ok) throw new Error(await errorDetail(res, 'The server could not complete the request'));
    return (await res.json()) as DonorPipelineItem;
  },

  // Interactions
  async getInteractions() {
    const res = await fetch(API_BASE_URL + '/api/v1/interactions');
    if (!res.ok) throw new Error(await errorDetail(res, 'The server could not complete the request'));
    return (await res.json()) as InteractionHistory[];
  },

  async addInteraction(interaction: Partial<InteractionHistory>) {
    const res = await fetch(API_BASE_URL + '/api/v1/interactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(interaction),
    });
    if (!res.ok) throw new Error(await errorDetail(res, 'The server could not complete the request'));
    return (await res.json()) as InteractionHistory;
  },

  // Contributions & Inventory & Tasks
  async getContributions() {
    const res = await fetch(API_BASE_URL + '/api/v1/contributions');
    if (!res.ok) throw new Error(await errorDetail(res, 'The server could not complete the request'));
    return (await res.json()) as Contribution[];
  },

  async getInventory() {
    const res = await fetch(API_BASE_URL + '/api/v1/inventory');
    if (!res.ok) throw new Error(await errorDetail(res, 'The server could not complete the request'));
    return (await res.json()) as InventoryItem[];
  },

  async getTasks() {
    const res = await fetch(API_BASE_URL + '/api/v1/tasks');
    if (!res.ok) throw new Error(await errorDetail(res, 'The server could not complete the request'));
    return (await res.json()) as OperationalTask[];
  },

  async toggleTask(id: string) {
    const res = await fetch(`${API_BASE_URL}/api/v1/tasks/${id}/toggle`, { method: 'PUT' });
    if (!res.ok) throw new Error(await errorDetail(res, 'The server could not complete the request'));
    return (await res.json()) as OperationalTask;
  },

  // WhatsApp
  async getWhatsAppMessages() {
    const res = await fetch(API_BASE_URL + '/api/v1/whatsapp/messages');
    if (!res.ok) throw new Error(await errorDetail(res, 'The server could not complete the request'));
    return (await res.json()) as WhatsAppMessage[];
  },

  async getWhatsAppTemplates() {
    const res = await fetch(API_BASE_URL + '/api/v1/whatsapp/templates');
    if (!res.ok) throw new Error(await errorDetail(res, 'The server could not complete the request'));
    return (await res.json()) as WhatsAppTemplate[];
  },

  async sendWhatsAppMessage(data: { toPhone: string; toName: string; content: string; templateName?: string; donorId?: string }) {
    const res = await fetch(API_BASE_URL + '/api/v1/whatsapp/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error(await errorDetail(res, 'The server could not complete the request'));
    return (await res.json()) as WhatsAppMessage;
  },

  async simulateIncomingWhatsApp(data: { fromPhone: string; fromName: string; messageText: string; donorId?: string }) {
    const res = await fetch(API_BASE_URL + '/api/v1/whatsapp/simulate-incoming', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error(await errorDetail(res, 'The server could not complete the request'));
    return res.json();
  },

  // Dashboard Metrics
  async getDashboardMetrics() {
    const res = await fetch(API_BASE_URL + '/api/v1/dashboard/metrics');
    if (!res.ok) throw new Error(await errorDetail(res, 'The server could not complete the request'));
    return (await res.json()) as {
      totalCsrPartners: number;
      totalDonors: number;
      totalFundsRaised: number;
      totalCommitted: number;
      activePipelineValue: number;
      proposalsInReview: number;
      whatsappDeliveryRate: number;
      pendingTasksCount: number;
      inventoryUnitsDispatched: number;
      recentInteractions: InteractionHistory[];
      pipelineByStage: { stage: string; count: number; value: number }[];
      monthlyFundraising: { month: string; received: number; target: number; required: number }[];
    };
  },

  // MongoDB Inspector Query
  async queryMongoDb(collection: string, findQuery?: Record<string, any>) {
    const res = await fetch(API_BASE_URL + '/api/v1/mongodb/query', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ collection, findQuery }),
    });
    if (!res.ok) throw new Error(await errorDetail(res, 'The server could not complete the request'));
    return res.json();
  },

  // Donations (CharityERP exports + PHP Office receipts)
  async getDonationSummary(on: string) {
    const res = await fetch(`${API_BASE_URL}/api/v1/donations/summary?on=${on}`);
    if (!res.ok) throw new Error(await errorDetail(res, 'Could not load donation figures'));
    return (await res.json()) as DonationSummary;
  },

  async getDonationOptions() {
    const res = await fetch(API_BASE_URL + '/api/v1/donations/options');
    if (!res.ok) throw new Error(await errorDetail(res, 'Could not load the filter lists'));
    return (await res.json()) as DonationOptions;
  },

  async searchDonations(filters: Record<string, string>) {
    const query = new URLSearchParams(Object.entries(filters).filter(([, v]) => v.trim() !== ''));
    const res = await fetch(`${API_BASE_URL}/api/v1/donations?${query}`);
    if (!res.ok) throw new Error(await errorDetail(res, 'Could not search donations'));
    return (await res.json()) as DonationSearchResult;
  },

  async getDonationReport(from: string, to: string) {
    const res = await fetch(`${API_BASE_URL}/api/v1/donations/report?from=${from}&to=${to}`);
    if (!res.ok) throw new Error(await errorDetail(res, 'Could not load the report'));
    return (await res.json()) as DonationReport;
  },

  async getDonorBirthdays(on: string, from?: string, to?: string) {
    const query = new URLSearchParams({ on, ...(from && to ? { from, to } : {}) });
    const res = await fetch(`${API_BASE_URL}/api/v1/donations/birthdays?${query}`);
    if (!res.ok) throw new Error(await errorDetail(res, 'Could not load birthdays'));
    return (await res.json()) as DonorBirthdays;
  },

  async getDuplicateDonors(by: string, organisations: boolean) {
    const res = await fetch(`${API_BASE_URL}/api/v1/donations/duplicates?by=${by}&organisations=${organisations}`);
    if (!res.ok) throw new Error(await errorDetail(res, 'Could not look for duplicate donors'));
    return (await res.json()) as DuplicateDonorGroup[];
  },

  async mergeDonors(keep: string, merge: string[]) {
    const res = await fetch(API_BASE_URL + '/api/v1/donations/merge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keep, merge }),
    });
    if (!res.ok) throw new Error(await errorDetail(res, 'Could not merge the donors'));
    return (await res.json()) as { kept: string; merged: number; donationsMoved: number };
  },

  async importDonations(file: File) {
    const res = await fetch(`${API_BASE_URL}/api/v1/donations/import?filename=${encodeURIComponent(file.name)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: file,
    });
    if (!res.ok) throw new Error(await errorDetail(res, 'Could not import the file'));
    return (await res.json()) as DonationImportResult;
  },
};
