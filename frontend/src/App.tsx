import React, { useState, useCallback, useEffect } from 'react';
import { User } from './types';
import { Navbar } from './components/Navbar';
import { Sidebar } from './components/Sidebar';
import { DashboardOverview } from './pages/DashboardOverview';
import { UnifiedDatabaseHub } from './pages/UnifiedDatabaseHub';
import { ProposalCreator } from './pages/ProposalCreator';
import { ReportGenerator } from './pages/ReportGenerator';
import { DonationReceiptGenerator } from './pages/DonationReceiptGenerator';
import { WhatsappIntegrationSuite } from './pages/WhatsappIntegrationSuite';
import { LoginPage } from './pages/LoginPage';
import { ImpactReports } from './pages/ImpactReports';
import { Donations, DONATION_VIEWS } from './pages/Donations';
import { UserManagement } from './pages/UserManagement';
import { useLanguage } from './context/LanguageContext';
import { api, SIGNED_OUT_EVENT } from './services/api';
import { canOpen, isAdmin } from './access';

export default function App() {
  const { tr } = useLanguage();
  // There is no public page: signed out, the sign-in screen is all there is.
  const [user, setUser] = useState<User | null>(null);
  // While a saved sign-in is being checked with the server, show nothing rather than the login.
  const [checkingSession, setCheckingSession] = useState(true);
  const [activeTab, setActiveTab] = useState('dashboard');
  // Desktop sidebar: collapsed to icons (remembered); mobile: right-hand drawer open.
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => localStorage.getItem('sidebarCollapsed') === '1');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const closeMobileNav = useCallback(() => setMobileNavOpen(false), []);
  const toggleSidebar = () =>
    setSidebarCollapsed((c) => {
      localStorage.setItem('sidebarCollapsed', c ? '0' : '1');
      return !c;
    });

  // Pre-filled WhatsApp state when triggered from other views
  const [whatsappPhone, setWhatsappPhone] = useState('+918179308777');
  const [whatsappName, setWhatsappName] = useState(() => tr('Bank Of India Pandharpur', 'बँक ऑफ इंडिया, पंढरपूर'));
  const [whatsappDefaultText, setWhatsappDefaultText] = useState('');

  const handleLoginSuccess = (loggedInUser: User) => {
    setUser(loggedInUser);
    setActiveTab('dashboard');
  };

  // Restore a saved sign-in, and sign out when the server rejects it (expired or disabled).
  useEffect(() => {
    api.getMe().then((me) => {
      setUser(me);
      setCheckingSession(false);
    });
    const onSignedOut = () => setUser(null);
    window.addEventListener(SIGNED_OUT_EVENT, onSignedOut);
    return () => window.removeEventListener(SIGNED_OUT_EVENT, onSignedOut);
  }, []);

  const handleLogout = () => {
    api.logout();
    setUser(null);
    setMobileNavOpen(false);
    setActiveTab('dashboard');
  };

  // Employees only reach their own screens (the server refuses the rest anyway).
  const navigate = (tab: string) => {
    if (canOpen(user, tab)) setActiveTab(tab);
  };

  const handleOpenWhatsAppForContact = (phone: string, name: string, defaultText?: string) => {
    setWhatsappPhone(phone);
    setWhatsappName(name);
    setWhatsappDefaultText(defaultText || '');
    navigate('whatsapp-suite');
  };

  if (checkingSession) {
    return <div className="min-h-screen bg-slate-50" />;
  }

  if (!user) {
    return <LoginPage onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans selection:bg-[#039583] selection:text-white">
      {/* Top Bar Navigation */}
      <Navbar
        user={user}
        onOpenQuickOutreach={() => navigate('whatsapp-suite')}
        onOpenAddPartner={() => navigate('csr-database')}
        onLogout={handleLogout}
        onOpenMenu={() => setMobileNavOpen(true)}
      />

      {/* Main Workspace Layout */}
      <div className="flex-1 flex flex-col md:flex-row">
        {/* Navigation: left on desktop (collapsible), right-hand drawer on mobile */}
        <Sidebar
          activeTab={activeTab}
          setActiveTab={navigate}
          user={user}
          collapsed={sidebarCollapsed}
          onToggleCollapsed={toggleSidebar}
          mobileOpen={mobileNavOpen}
          onCloseMobile={closeMobileNav}
        />

        {/* Viewport Workspace Canvas */}
        <main className="flex-1 min-w-0 overflow-x-hidden">
          {/* A screen this account can't open is never shown */}
          {canOpen(user, activeTab) && (
            <>
              {/* Dashboard Overview */}
              {activeTab === 'dashboard' && (
                <DashboardOverview
                  onNavigateTab={navigate}
                  onOpenQuickOutreach={() => navigate('whatsapp-suite')}
                  canOpenTab={(tab) => canOpen(user, tab)}
                />
              )}

              {/* Merged Database Hub (CSR Database, Donor CRM, Centralised Records) */}
              {(activeTab === 'csr-database' || activeTab === 'donor-pipeline' || activeTab === 'donor-records') && (
                <UnifiedDatabaseHub
                  onOpenWhatsAppOutreach={handleOpenWhatsAppForContact}
                  initialSubTab={
                    activeTab === 'donor-pipeline' 
                      ? 'pipeline' 
                      : activeTab === 'donor-records' 
                      ? 'records' 
                      : 'csr'
                  }
                />
              )}

              {/* Proposal Creator */}
              {activeTab === 'proposal-creator' && (
                <ProposalCreator
                  onOpenWhatsAppOutreach={handleOpenWhatsAppForContact}
                />
              )}

              {/* Report Generator */}
              {activeTab === 'report-generator' && (
                <ReportGenerator />
              )}

              {/* Funder impact reports */}
              {activeTab === 'impact-reports' && <ImpactReports />}

              {/* Donation screens (Search Donation, Donation Report, Birthdays, Merge Donor, Import) */}
              {DONATION_VIEWS[activeTab] && <Donations key={activeTab} view={DONATION_VIEWS[activeTab]} />}

              {/* Donation Receipt Generator */}
              {activeTab === 'receipt-generator' && (
                <DonationReceiptGenerator
                  onOpenWhatsAppOutreach={handleOpenWhatsAppForContact}
                />
              )}

              {activeTab === 'whatsapp-suite' && (
                <WhatsappIntegrationSuite
                  initialPhone={whatsappPhone}
                  initialName={whatsappName}
                  initialText={whatsappDefaultText}
                />
              )}
              {/* Accounts (admin) */}
              {activeTab === 'users' && isAdmin(user) && <UserManagement currentUser={user} />}
            </>
          )}

        </main>
      </div>
    </div>
  );
}
