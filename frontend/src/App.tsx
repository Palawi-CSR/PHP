import React, { useState, useEffect, useCallback } from 'react';
import { User } from './types';
import { Navbar } from './components/Navbar';
import { Sidebar } from './components/Sidebar';
import { HomePage } from './pages/HomePage';
import { DashboardOverview } from './pages/DashboardOverview';
import { UnifiedDatabaseHub } from './pages/UnifiedDatabaseHub';
import { ProposalCreator } from './pages/ProposalCreator';
import { ReportGenerator } from './pages/ReportGenerator';
import { DonationReceiptGenerator } from './pages/DonationReceiptGenerator';
import { WhatsappIntegrationSuite } from './pages/WhatsappIntegrationSuite';
import { LoginPage } from './pages/LoginPage';
import { ImpactReports } from './pages/ImpactReports';
import { Donations, DONATION_VIEWS } from './pages/Donations';
import { api } from './services/api';
import { useLanguage } from './context/LanguageContext';

export default function App() {
  const { tr } = useLanguage();
  // Start signed out on the public home page; signing in opens the role's own screen.
  const [user, setUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState('home');
  const [metrics, setMetrics] = useState<any>(null);
  const [showLoginScreen, setShowLoginScreen] = useState(false);
  // Desktop sidebar: collapsed to icons (remembered); mobile: right-hand drawer open.
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => localStorage.getItem('sidebarCollapsed') === '1');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const closeMobileNav = useCallback(() => setMobileNavOpen(false), []);
  const toggleSidebar = () =>
    setSidebarCollapsed((c) => {
      localStorage.setItem('sidebarCollapsed', c ? '0' : '1');
      return !c;
    });
  const showSidebar = !(!user && activeTab === 'home');

  // Pre-filled WhatsApp state when triggered from other views
  const [whatsappPhone, setWhatsappPhone] = useState('+918179308777');
  const [whatsappName, setWhatsappName] = useState(() => tr('Bank Of India Pandharpur', 'बँक ऑफ इंडिया, पंढरपूर'));
  const [whatsappDefaultText, setWhatsappDefaultText] = useState('');

  useEffect(() => {
    api.getDashboardMetrics().then(setMetrics).catch(console.error);
  }, []);

  const handleLoginSuccess = (loggedInUser: User) => {
    setUser(loggedInUser);
    setShowLoginScreen(false);
    setActiveTab('dashboard');
  };

  const handleLogout = () => {
    setUser(null);
    setActiveTab('home');
  };

  // Signed-out visitors only see the home page; any other screen asks them to sign in first.
  const navigate = (tab: string) => {
    if (!user && tab !== 'home') {
      setShowLoginScreen(true);
      return;
    }
    setActiveTab(tab);
  };

  const handleOpenWhatsAppForContact = (phone: string, name: string, defaultText?: string) => {
    setWhatsappPhone(phone);
    setWhatsappName(name);
    setWhatsappDefaultText(defaultText || '');
    setActiveTab('whatsapp-suite');
  };

  if (showLoginScreen) {
    return (
      <LoginPage
        onLoginSuccess={handleLoginSuccess}
        onContinueAsGuest={() => {
          setShowLoginScreen(false);
          if (!user) setActiveTab('home');
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans selection:bg-[#039583] selection:text-white">
      {/* Top Bar Navigation */}
      <Navbar
        user={user}
        onOpenQuickOutreach={() => navigate('whatsapp-suite')}
        onOpenAddPartner={() => navigate('csr-database')}
        onOpenLogin={() => setShowLoginScreen(true)}
        onLogout={handleLogout}
        onOpenMenu={showSidebar ? () => setMobileNavOpen(true) : undefined}
      />

      {/* Main Workspace Layout */}
      <div className="flex-1 flex flex-col md:flex-row">
        {/* Navigation: left on desktop (collapsible), right-hand drawer on mobile; hidden on the public home page */}
        {showSidebar && (
          <Sidebar
            activeTab={activeTab}
            setActiveTab={navigate}
            user={user}
            collapsed={sidebarCollapsed}
            onToggleCollapsed={toggleSidebar}
            mobileOpen={mobileNavOpen}
            onCloseMobile={closeMobileNav}
          />
        )}

        {/* Viewport Workspace Canvas */}
        <main className="flex-1 min-w-0 overflow-x-hidden">
          {/* Public Home Page - Only rendered when signed out */}
          {!user && activeTab === 'home' && (
            <HomePage
              onNavigateTab={navigate}
              onOpenQuickOutreach={() => navigate('whatsapp-suite')}
              metrics={metrics}
            />
          )}

          {/* Signed-in features (Admin) */}
          {user && (
            <>
              {/* Dashboard Overview */}
              {activeTab === 'dashboard' && (
                <DashboardOverview
                  onNavigateTab={(tab) => setActiveTab(tab)}
                  onOpenQuickOutreach={() => setActiveTab('whatsapp-suite')}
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
            </>
          )}

        </main>
      </div>
    </div>
  );
}
