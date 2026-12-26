import { User } from './types';

/**
 * Screens an Employee can open. Admins can open every screen. The server enforces the same
 * split (backend/app/api/router.py): this list only keeps the menu and links in step with it.
 */
export const EMPLOYEE_TABS = new Set([
  'dashboard',
  'search-donation',
  'donation-report',
  'birthdays',
  'receipt-generator',
  'whatsapp-suite',
]);

export const isAdmin = (user: User | null) => user?.role === 'Admin';

export const canOpen = (user: User | null, tab: string) => !!user && (isAdmin(user) || EMPLOYEE_TABS.has(tab));
