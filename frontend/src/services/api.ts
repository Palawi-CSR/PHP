import { CSRPartner, DonorRecord, DonorPipelineItem, InteractionHistory, Contribution, InventoryItem, OperationalTask, WhatsAppMessage, WhatsAppTemplate, SystemMetric, RegisterEntries, DocumentSection, LibraryDocument, DonationReceipt, DonationReceiptInput, ReceiptSummary, ImpactReport } from '../types';

// Empty in development: Vite proxies /api to the FastAPI server (see vite.config.ts).
// Set VITE_API_BASE_URL (e.g. https://api.example.org) when the API lives on another origin.
export const API_BASE_URL: string = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

// Super Admin session token. Kept in sessionStorage, so closing the tab signs the Super Admin out.
const SESSION_KEY = 'palawi.superAdminSession';

export const superAdminSession = {
  token(): string | null {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const { token, expiresAt } = JSON.parse(raw) as { token: string; expiresAt: number };
      if (!token || expiresAt * 1000 <= Date.now()) {
        sessionStorage.removeItem(SESSION_KEY);
        return null;
      }
      return token;
    } catch {
      return null;
    }
  },
  save(token: string, expiresAt: number) {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token, expiresAt }));
  },
  clear() {
    sessionStorage.removeItem(SESSION_KEY);
  },
};

const authHeaders = (): Record<string, string> => {
  const token = superAdminSession.token();
  return token ? { Authorization: `Bearer ${token}` } : {};
};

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
    return res.json();
  },

  async getMe() {
    const res = await fetch(API_BASE_URL + '/api/v1/auth/me');
    return res.json();
  },

  /** Signs in the Super Admin and stores the session token. Throws with the server's message on failure. */
  async superAdminLogin(email: string, password: string) {
    const res = await fetch(API_BASE_URL + '/api/v1/auth/super-admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) throw new Error(await errorDetail(res, 'Sign-in failed'));
    const data = (await res.json()) as { token: string; expiresAt: number; user: { id: string; name: string; email: string; role: 'Super Admin' } };
    superAdminSession.save(data.token, data.expiresAt);
    return data.user;
  },

  /** True while the stored Super Admin token is still accepted by the server. */
  async hasSuperAdminSession() {
    if (!superAdminSession.token()) return false;
    const res = await fetch(API_BASE_URL + '/api/v1/auth/session', { headers: authHeaders() });
    if (!res.ok) superAdminSession.clear();
    return res.ok;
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

  // Document library (legal certificates, proposals, head office registers)
  async getDocuments(section: DocumentSection) {
    const res = await fetch(`${API_BASE_URL}/api/v1/documents?section=${section}`, { headers: authHeaders() });
    if (res.status === 401) {
      superAdminSession.clear();
      throw new Error('Super Admin sign-in required');
    }
    if (!res.ok) throw new Error(await errorDetail(res, 'Could not load documents'));
    return (await res.json()) as LibraryDocument[];
  },

  /** Typed-in entries of a scanned register (same access rules as the document). */
  async getDocumentEntries(docId: string) {
    const res = await fetch(`${API_BASE_URL}/api/v1/documents/${encodeURIComponent(docId)}/entries`, { headers: authHeaders() });
    if (res.status === 401) {
      superAdminSession.clear();
      throw new Error('Super Admin sign-in required');
    }
    if (!res.ok) throw new Error(await errorDetail(res, 'Could not load the entries'));
    return (await res.json()) as RegisterEntries;
  },

  /** Downloads a document in ranges (with the Super Admin token when needed) and returns it as a Blob. */
  async fetchDocumentFile(doc: LibraryDocument, onProgress?: (fraction: number) => void) {
    const parts: Blob[] = [];
    let received = 0;
    while (received < doc.size) {
      const end = Math.min(received + DOWNLOAD_CHUNK_BYTES, doc.size) - 1;
      if (!doc.url) throw new Error('This register has no scanned file');
      const res = await fetch(API_BASE_URL + doc.url, { headers: { ...authHeaders(), Range: `bytes=${received}-${end}` } });
      if (res.status === 401) {
        superAdminSession.clear();
        throw new Error('Super Admin sign-in required');
      }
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
    return (await res.json()) as CSRPartner[];
  },

  async addCsrPartner(partner: Partial<CSRPartner>) {
    const res = await fetch(API_BASE_URL + '/api/v1/csr-partners', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(partner),
    });
    return (await res.json()) as CSRPartner;
  },

  async updateCsrPartner(id: string, updates: Partial<CSRPartner>) {
    const res = await fetch(`${API_BASE_URL}/api/v1/csr-partners/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    return (await res.json()) as CSRPartner;
  },

  async deleteCsrPartner(id: string) {
    const res = await fetch(`${API_BASE_URL}/api/v1/csr-partners/${id}`, { method: 'DELETE' });
    return res.json();
  },

  // Donor Records
  async getDonors() {
    const res = await fetch(API_BASE_URL + '/api/v1/donors');
    return (await res.json()) as DonorRecord[];
  },

  async addDonor(donor: Partial<DonorRecord>) {
    const res = await fetch(API_BASE_URL + '/api/v1/donors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(donor),
    });
    return (await res.json()) as DonorRecord;
  },

  // Pipeline
  async getPipeline() {
    const res = await fetch(API_BASE_URL + '/api/v1/pipeline');
    return (await res.json()) as DonorPipelineItem[];
  },

  async addPipelineItem(item: Partial<DonorPipelineItem>) {
    const res = await fetch(API_BASE_URL + '/api/v1/pipeline', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(item),
    });
    return (await res.json()) as DonorPipelineItem;
  },

  async updatePipelineItem(id: string, updates: Partial<DonorPipelineItem>) {
    const res = await fetch(`${API_BASE_URL}/api/v1/pipeline/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    return (await res.json()) as DonorPipelineItem;
  },

  // Interactions
  async getInteractions() {
    const res = await fetch(API_BASE_URL + '/api/v1/interactions');
    return (await res.json()) as InteractionHistory[];
  },

  async addInteraction(interaction: Partial<InteractionHistory>) {
    const res = await fetch(API_BASE_URL + '/api/v1/interactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(interaction),
    });
    return (await res.json()) as InteractionHistory;
  },

  // Contributions & Inventory & Tasks
  async getContributions() {
    const res = await fetch(API_BASE_URL + '/api/v1/contributions');
    return (await res.json()) as Contribution[];
  },

  async getInventory() {
    const res = await fetch(API_BASE_URL + '/api/v1/inventory');
    return (await res.json()) as InventoryItem[];
  },

  async getTasks() {
    const res = await fetch(API_BASE_URL + '/api/v1/tasks');
    return (await res.json()) as OperationalTask[];
  },

  async toggleTask(id: string) {
    const res = await fetch(`${API_BASE_URL}/api/v1/tasks/${id}/toggle`, { method: 'PUT' });
    return (await res.json()) as OperationalTask;
  },

  // WhatsApp
  async getWhatsAppMessages() {
    const res = await fetch(API_BASE_URL + '/api/v1/whatsapp/messages');
    return (await res.json()) as WhatsAppMessage[];
  },

  async getWhatsAppTemplates() {
    const res = await fetch(API_BASE_URL + '/api/v1/whatsapp/templates');
    return (await res.json()) as WhatsAppTemplate[];
  },

  async sendWhatsAppMessage(data: { toPhone: string; toName: string; content: string; templateName?: string; donorId?: string }) {
    const res = await fetch(API_BASE_URL + '/api/v1/whatsapp/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return (await res.json()) as WhatsAppMessage;
  },

  async simulateIncomingWhatsApp(data: { fromPhone: string; fromName: string; messageText: string; donorId?: string }) {
    const res = await fetch(API_BASE_URL + '/api/v1/whatsapp/simulate-incoming', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  // Dashboard Metrics
  async getDashboardMetrics() {
    const res = await fetch(API_BASE_URL + '/api/v1/dashboard/metrics');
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
    return res.json();
  },
};
