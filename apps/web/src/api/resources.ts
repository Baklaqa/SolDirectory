import { ApiError, SESSION_ENDED_EVENT, api, apiFetch, setToken } from './client';
import type {
  WorkerMasked,
  WorkerProfile,
  Lead,
  PlanConfig,
  PaginatedResult,
  WorkerSearchQuery,
  Role,
} from '@soldirectory/shared-types';

// --- Auth ---

interface AuthResponse {
  token: string;
  user: { id: string; name: string; role: Role };
}

export async function login(email: string, password: string, code?: string): Promise<AuthResponse> {
  const res = await api.post<AuthResponse>('/auth/login', { email, password, ...(code ? { code } : {}) });
  setToken(res.token);
  return res;
}

export async function signup(input: {
  name: string;
  email: string;
  mobile: string;
  password: string;
  role: Role;
  referralCode?: string;
  businessName?: string;
  abn?: string;
}): Promise<AuthResponse> {
  const res = await api.post<AuthResponse>('/auth/signup', input);
  setToken(res.token);
  return res;
}

export function logout() {
  setToken(null);
}

// --- Workers ---

export function searchWorkers(query: WorkerSearchQuery): Promise<PaginatedResult<WorkerMasked>> {
  const params = new URLSearchParams();
  Object.entries(query).forEach(([k, v]) => {
    if (v !== undefined && v !== '' && v !== null) params.set(k, String(v));
  });
  return api.get<PaginatedResult<WorkerMasked>>(`/workers?${params.toString()}`);
}

export function getWorkerProfile(id: string): Promise<WorkerProfile> {
  return api.get<WorkerProfile>(`/workers/${id}`);
}

export function requestContact(id: string): Promise<{ status: string; message: string }> {
  return api.post(`/workers/${id}/contact-request`);
}

// --- Leads ---

export function listLeads(): Promise<Lead[]> {
  return api.get<Lead[]>('/leads');
}

// Paid-plan-only — "browse nearby requests" (leads that score as a
// genuine match but missed the per-enquiry notify cap). Throws
// ApiError with code PLAN_REQUIRED on a starter plan; callers already
// handle that same code from unlockLead.
export function listNearbyLeads(): Promise<Lead[]> {
  return api.get<Lead[]>('/leads/browse/nearby');
}

// Requests matched to this provider that filled up (or were closed) before they unlocked them. Masked details only.
export type MissedLead = Lead & { unlocksUsed: number; missedBecause: 'filled' | 'closed' };
export function listMissedLeads(): Promise<MissedLead[]> {
  return api.get<MissedLead[]>('/leads/missed');
}

/** What the request screen shows for one request: what this provider may see, the suburb on a map, the places taken, and the history. */
export interface LeadActivity {
  lead: Lead;
  area: { suburb: string; state: string | null; lat: number; lng: number } | null;
  state: 'open' | 'filled' | 'closed';
  slots: { used: number; max: number; left: number; youUnlocked: boolean };
  declined: boolean;
  origin: 'matched' | 'named' | 'shared' | 'nearby';
  events: { key: string; label: string; at: string }[];
}
export function getLeadActivity(id: string): Promise<LeadActivity> {
  return api.get<LeadActivity>(`/leads/${id}/activity`);
}

/** Records that this provider opened the request (the person who made it is told once, the first time any matched provider does). */
export function markLeadOpened(id: string): Promise<{ viewed: boolean }> {
  return api.post<{ viewed: boolean }>(`/leads/${id}/view`);
}

export function declineLead(id: string): Promise<{ id: string; status: string }> {
  return api.post<{ id: string; status: string }>(`/leads/${id}/decline`);
}

export function reportLeadProblem(id: string, reason: 'invalid_contact' | 'duplicate'): Promise<{ reported: boolean }> {
  return api.post<{ reported: boolean }>(`/leads/${id}/report-problem`, { reason });
}

export function unlockLead(id: string): Promise<Lead> {
  // A fresh idempotency key per user action — a retry of the SAME
  // click should reuse it, but that's a UI-level concern (disable
  // the button while in flight) rather than something to fake here.
  const idempotencyKey = crypto.randomUUID();
  return api.post<Lead>(`/leads/${id}/unlock`, undefined, { idempotencyKey });
}

// --- Capacity confirmation ---

export function confirmCapacityByToken(token: string): Promise<{ confirmed: boolean; providerName?: string }> {
  return api.post('/capacity/confirm', { token });
}

export function confirmCapacityNow(): Promise<{ confirmed: boolean; lastCapacityConfirmedAt: string; listingPaused: boolean }> {
  return api.post('/capacity/confirm-now');
}

// Explicit, reversible opt-in to SMS alerts (never on by default).
export function setSmsPreference(enabled: boolean): Promise<{ smsNotifications: boolean }> {
  return apiFetch('/capacity/sms-preference', { method: 'PATCH', body: JSON.stringify({ enabled }) });
}

// --- Plans ---

export function getPlans(): Promise<PlanConfig[]> {
  return api.get<PlanConfig[]>('/plans');
}

export interface Billing {
  plan: PlanConfig['key'];
  planStatus: 'active' | 'trial' | 'expired' | 'cancelled' | 'suspended';
  renewsOrEndsAt: string | null;
  hasBillingAccount: boolean;
  leadUnlocksUsed: number;
  paymentsEnabled: boolean;
}
export const getBilling = () => api.get<Billing>('/plans/billing');
/** Starts Stripe Checkout; the plan itself only changes once Stripe's webhook confirms payment. */
export const startCheckout = (planKey: PlanConfig['key']) => api.post<{ url: string }>('/plans/checkout', { planKey });
export const openBillingPortal = () => api.post<{ url: string }>('/plans/portal');

// --- Onboarding ---

export function getOnboarding() {
  return api.get('/onboarding');
}

export interface OnboardingCheck { key: string; label: string; result: 'pass' | 'warn' | 'fail'; message: string; fixStep?: string }
export interface OnboardingVerification { status: 'checked' | 'in_review' | 'needs_attention'; checks: OnboardingCheck[] }

export function saveOnboardingStep(stepKey: string, data: Record<string, unknown>) {
  return api.post<{ status: 'saved'; verification: OnboardingVerification | null }>(`/onboarding/${stepKey}`, { data });
}

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

/**
 * Uploads a document through the site's own API in one signed-in request, and reports progress as it goes.
 * Always settles with a plain-English message: a slow or failed upload ends in an error here, never in a spinner that stays on screen.
 */
export interface PolicyReviewData {
  status: 'ok' | 'gaps' | 'unreadable';
  covered: number;
  total: number;
  missing: { key: string; label: string; advice: string; essential: boolean }[];
  note: string | null;
}

export function uploadProviderDocument(kind: string, file: File, onProgress: (percent: number) => void): Promise<{ filename: string; size: number; review: PolicyReviewData | null }> {
  return new Promise((resolve, reject) => {
    const token = localStorage.getItem('sd_token');
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${(import.meta as any).env?.VITE_API_URL ?? '/api'}/onboarding/documents?kind=${encodeURIComponent(kind)}&filename=${encodeURIComponent(file.name)}`);
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.timeout = 90_000;
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => {
      let body: any = {};
      try { body = JSON.parse(xhr.responseText); } catch { /* not JSON: a gateway page */ }
      if (xhr.status >= 200 && xhr.status < 300) return resolve({ ...body.document, review: body.review ?? null });
      if (xhr.status === 401) {
        // The same thing the rest of the app does when a sign-in ends: forget it and send the person to the login page.
        localStorage.removeItem('sd_token');
        window.dispatchEvent(new Event(SESSION_ENDED_EVENT));
        return reject(new ApiError('Your sign-in has ended. Please sign in again.', 401));
      }
      const message = xhr.status === 413 ? 'That file is too large. The limit is 10 MB.'
        : xhr.status === 502 || xhr.status === 503 || xhr.status === 504 ? 'The upload could not be completed just now. Please try again in a minute.'
        : body?.error ?? 'The upload failed. Please try again.';
      reject(new ApiError(message, xhr.status));
    };
    xhr.onerror = () => reject(new ApiError('We could not reach the server. Check your connection and try again.', 0));
    xhr.ontimeout = () => reject(new ApiError('The upload took too long. Check your connection and try again.', 0));
    xhr.send(file);
  });
}

export function removeProviderDocument(kind: string) {
  return apiFetch<{ removed: boolean }>(`/onboarding/documents/${encodeURIComponent(kind)}`, { method: 'DELETE' });
}

export function getUploadUrl(kind: string, contentType: string, filename: string, size: number) {
  return api.post<{ uploadUrl: string; key: string }>('/onboarding/upload-url', { kind, contentType, filename, size });
}

export function completeUpload(kind: string, contentType: string, filename: string, size: number, key: string) {
  return api.post<{ status: 'complete' }>('/onboarding/upload-complete', { kind, contentType, filename, size, key });
}

// --- Verification (admin) ---

export function listVerificationQueue(status?: string) {
  return api.get(`/verification${status ? `?status=${status}` : ''}`);
}

export function getVerificationDetail(id: string) {
  return api.get(`/verification/${id}`);
}

export function markDocument(workerId: string, docIndex: number, mark: 'verified' | 'flagged') {
  return api.post(`/verification/${workerId}/documents/mark`, { docIndex, mark });
}

export function approveWorker(workerId: string) {
  return api.post(`/verification/${workerId}/approve`);
}

export function rejectWorker(workerId: string, reason: string, note?: string) {
  return api.post(`/verification/${workerId}/reject`, { reason, note });
}

interface AdminProviderRow {
  id: string; legalEntityName: string; tradingName: string; abn: string; plan: string;
  intakeStatus: string; accountStatus: 'active' | 'suspended';
  ownerName: string | null; ownerEmail: string | null;
}
interface AdminProviderListResult { items: AdminProviderRow[]; page: number; limit: number; total: number; hasMore: boolean; }

const ADMIN_API_URL = (import.meta as any).env?.VITE_API_URL ?? '/api';
function adminAuthHeaders(): Record<string, string> {
  const token = localStorage.getItem('sd_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function listProvidersAdmin(status?: 'active' | 'suspended'): Promise<AdminProviderListResult> {
  const qs = status ? `?status=${status}` : '';
  const res = await fetch(`${ADMIN_API_URL}/admin/providers${qs}`, { headers: adminAuthHeaders() });
  if (!res.ok) throw new ApiError((await res.json()).error ?? 'Request failed', res.status);
  return res.json();
}

export async function getProviderAdmin(id: string) {
  const res = await fetch(`${ADMIN_API_URL}/admin/providers/${id}`, { headers: adminAuthHeaders() });
  if (!res.ok) throw new ApiError((await res.json()).error ?? 'Request failed', res.status);
  return res.json();
}

export async function setProviderAccountStatus(id: string, status: 'active' | 'suspended') {
  const res = await fetch(`${ADMIN_API_URL}/admin/providers/${id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', ...adminAuthHeaders() },
    body: JSON.stringify({ status }),
  });
  if (!res.ok) throw new ApiError((await res.json()).error ?? 'Request failed', res.status);
  return res.json();
}

// --- Public site stats (real aggregates; see api stats.controller.ts) ---

export interface PublicStats {
  providersListed: number;
  suburbsCovered: number;
  enquiriesLast30Days: number;
  /** null until enough real replies exist to publish an honest median */
  medianFirstReplyMinutes: number | null;
  providersByState: Record<string, number>;
  providersByService: Record<string, number>;
  generatedAt: string;
}

export function getPublicStats(): Promise<PublicStats> {
  return api.get<PublicStats>('/stats/public');
}

// --- Password recovery (api auth.controller.ts forgotPassword / resetPassword) ---

export function forgotPassword(email: string): Promise<{ message: string }> {
  return api.post<{ message: string }>('/auth/forgot-password', { email });
}

export function resetPassword(input: { email: string; token: string; newPassword: string }): Promise<{ message: string }> {
  return api.post<{ message: string }>('/auth/reset-password', input);
}
