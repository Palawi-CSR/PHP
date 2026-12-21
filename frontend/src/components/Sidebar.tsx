import React, { useEffect } from 'react';
import { User } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { 
  Home,
  LayoutDashboard, 
  Building, 
  MessageSquareCode,
  Sparkles,
  FileSpreadsheet,
  FileCheck2,
  BarChart3,
  ExternalLink,
  Search,
  PieChart,
  Cake,
  GitMerge,
  FileUp,
  PanelLeftClose,
  PanelLeftOpen,
  X
} from 'lucide-react';

/** Menu sections, in the same order as CharityERP's menu. */
type NavGroup = 'main' | 'reports' | 'tools' | 'settings';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  user: User | null;
  /** Desktop only: show icons without labels. */
  collapsed: boolean;
  onToggleCollapsed: () => void;
  /** Mobile only: the drawer that slides in from the right. */
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  user,
  collapsed,
  onToggleCollapsed,
  mobileOpen,
  onCloseMobile,
}) => {
  const { t, tr } = useLanguage();

  // Mobile drawer: close on Escape and stop the page behind it from scrolling.
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCloseMobile();
    // Widening the window to desktop size closes the drawer.
    const desktop = window.matchMedia('(min-width: 768px)');
    const onResize = () => desktop.matches && onCloseMobile();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    desktop.addEventListener('change', onResize);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKey);
      desktop.removeEventListener('change', onResize);
    };
  }, [mobileOpen, onCloseMobile]);

  const groups: { id: NavGroup; label: string }[] = [
    { id: 'main', label: tr('Main', 'मुख्य') },
    { id: 'reports', label: tr('MIS & Reports', 'एमआयएस आणि अहवाल') },
    { id: 'tools', label: tr('Tools', 'साधने') },
    { id: 'settings', label: tr('Settings', 'सेटिंग्ज') },
  ];

  const allNavItems: {
    id: string;
    label: string;
    icon: React.ElementType;
    group: NavGroup;
    publicOnly?: boolean;
    external?: boolean;
    highlight?: boolean;
  }[] = [
    // Main
    { id: 'home', label: t('nav.howItWorks'), icon: Home, group: 'main', publicOnly: true }, // only when signed out
    { id: 'dashboard', label: t('nav.dashboard'), icon: LayoutDashboard, group: 'main' },
    { id: 'search-donation', label: tr('Search Donation', 'देणगी शोधा'), icon: Search, group: 'main' },
    { id: 'csr-database', label: t('nav.database'), icon: Building, group: 'main' },
    { id: 'whatsapp-suite', label: t('nav.whatsapp'), icon: MessageSquareCode, group: 'main', highlight: true },

    // MIS & Reports
    { id: 'donation-report', label: tr('Donation Report', 'देणगी अहवाल'), icon: PieChart, group: 'reports' },
    { id: 'impact-reports', label: tr('Impact Reports', 'परिणाम अहवाल'), icon: BarChart3, group: 'reports' },
    { id: 'report-generator', label: t('nav.reportGenerator'), icon: FileSpreadsheet, group: 'reports' },

    // Tools
    { id: 'birthdays', label: tr('Birthdays', 'वाढदिवस'), icon: Cake, group: 'tools' },
    { id: 'merge-donor', label: tr('Merge Donor', 'दाते एकत्र करा'), icon: GitMerge, group: 'tools' },
    { id: 'proposal-creator', label: t('nav.proposalCreator'), icon: Sparkles, group: 'tools' },
    { id: 'receipt-generator', label: t('nav.receiptGenerator'), icon: FileCheck2, group: 'tools' },

    // Settings
    { id: 'import-donations', label: tr('Import from CharityERP', 'CharityERP मधून आयात'), icon: FileUp, group: 'settings' },
  ];

  // Filter items based on user role and auth state
  const navItems = allNavItems.filter((item) => {
    // When signed out, hide internal tabs, show publicOnly
    if (!user && !item.publicOnly && item.id !== 'dashboard') return false;
    if (user && item.publicOnly) return false;

    return true;
  });

  /** The menu itself; `compact` shows icons only (collapsed desktop sidebar). */
  const renderNav = (compact: boolean, onPick: (id: string) => void) => (
    <nav className={`space-y-1 ${compact ? 'p-2' : 'p-3'}`}>
      {groups.map((group, index) => {
        const items = navItems.filter((item) => item.group === group.id);
        if (items.length === 0) return null;
        return (
          <div key={group.id} className="space-y-1">
            {compact ? (
              index > 0 && <div className="mx-2 my-2 border-t border-slate-200" />
            ) : (
              <p className="px-3 pt-3 pb-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">{group.label}</p>
            )}
            {items.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;

              return (
                <button
                  key={item.id}
                  onClick={() => onPick(item.id)}
                  title={compact ? item.label : undefined}
                  aria-label={item.label}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full flex items-center rounded-xl text-left transition-all ${
                    compact ? 'justify-center p-2' : 'gap-3 p-2.5'
                  } ${
                    isActive
                      ? 'bg-gradient-to-r from-[#023b77]/10 to-[#039583]/15 text-[#023b77] border border-[#039583]/30 font-bold shadow-2xs'
                      : 'hover:bg-slate-100/80 text-slate-700 border border-transparent'
                  }`}
                >
                  <div
                    className={`p-1.5 rounded-lg transition-colors shrink-0 ${
                      isActive
                        ? 'bg-gradient-to-tr from-[#023b77] to-[#039583] text-white shadow-xs'
                        : item.highlight
                        ? 'bg-[#039583]/15 text-[#039583]'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  {!compact && (
                    <>
                      <span className="text-xs font-semibold tracking-tight truncate">{item.label}</span>
                      {item.external && <ExternalLink className="w-3.5 h-3.5 ml-auto text-slate-400" />}
                    </>
                  )}
                </button>
              );
            })}
          </div>
        );
      })}
    </nav>
  );

  const footer = (compact: boolean) => (
    <div className="p-4 border-t border-slate-100 flex items-center justify-center gap-2 text-center text-[11px] text-slate-500 font-medium">
      <img
        src="/logo.png"
        alt={tr('Palawi', 'पालवी')}
        className="w-5 h-5 object-contain rounded-full border border-slate-200"
      />
      {!compact && <span>{tr('PHP Office • A Touch of Life', 'पीएचपी ऑफिस • जीवनाचा स्पर्श')}</span>}
    </div>
  );

  const collapseLabel = collapsed ? tr('Expand sidebar', 'साइडबार उघडा') : tr('Collapse sidebar', 'साइडबार लहान करा');

  return (
    <>
      {/* Desktop: on the left, collapsible to icons */}
      <aside
        className={`hidden md:flex sticky top-[69px] h-[calc(100vh-69px)] shrink-0 flex-col bg-white border-r border-slate-200 text-slate-700 font-sans transition-[width] duration-200 ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className={`flex ${collapsed ? 'justify-center' : 'justify-end'} px-2 pt-2`}>
          <button
            onClick={onToggleCollapsed}
            title={collapseLabel}
            aria-label={collapseLabel}
            aria-expanded={!collapsed}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#023b77] transition-colors"
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overflow-x-hidden">{renderNav(collapsed, setActiveTab)}</div>
        {footer(collapsed)}
      </aside>

      {/* Mobile: a drawer that slides in from the right */}
      <div className={`md:hidden fixed inset-0 z-40 ${mobileOpen ? '' : 'pointer-events-none'}`} aria-hidden={!mobileOpen}>
        <div
          onClick={onCloseMobile}
          className={`absolute inset-0 bg-slate-900/40 transition-opacity duration-200 ${mobileOpen ? 'opacity-100' : 'opacity-0'}`}
        />
        <aside
          role="dialog"
          aria-modal="true"
          aria-label={tr('Menu', 'मेनू')}
          className={`absolute right-0 top-0 h-full w-72 max-w-[85vw] flex flex-col bg-white border-l border-slate-200 shadow-2xl text-slate-700 font-sans transition-transform duration-200 ${
            mobileOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
            <span className="text-sm font-bold text-[#023b77]">{tr('Menu', 'मेनू')}</span>
            <button
              onClick={onCloseMobile}
              aria-label={tr('Close menu', 'मेनू बंद करा')}
              className="p-2 -mr-2 rounded-lg text-slate-500 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto">
            {renderNav(false, (id) => {
              setActiveTab(id);
              onCloseMobile();
            })}
          </div>
          {footer(false)}
        </aside>
      </div>
    </>
  );
};
