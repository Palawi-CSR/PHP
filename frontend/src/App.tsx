import React, { useState, useEffect } from 'react';
import { User } from './types';
import { Navbar } from './components/Navbar';
import { Sidebar } from './components/Sidebar';
import { HomePage } from './pages/HomePage';
import { DashboardOverview } from './pages/DashboardOverview';
import { UnifiedDatabaseHub } from './pages/UnifiedDatabaseHub';
import { ProposalCreator } from './pages/ProposalCreator';
import { ReportGenerator } from './pages/ReportGenerator';
import { DonationReceiptGenerator } from './pages/DonationReceiptGenerator';
import { ProductsAndRevenue } from './pages/ProductsAndRevenue';
import { WhatsappIntegrationSuite } from './pages/WhatsappIntegrationSuite';
import { LoginPage } from './pages/LoginPage';
import { HeadOfficeRegisters } from './pages/HeadOfficeRegisters';
import { ScannedRegisters } from './pages/ScannedRegisters';
import { ImpactReports } from './pages/ImpactReports';
import { api, superAdminSession } from './services/api';
import { openGateRegister } from './services/gateRegister';
import { useLanguage } from './context/LanguageContext';

export default function App() {
  const { tr } = useLanguage();
  // Start signed out on the public home page; signing in opens the role's own screen.
  const [user, setUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState('home');
  const [metrics, setMetrics] = useState<any>(null);
  const [showLoginScreen, setShowLoginScreen] = useState(false);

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
    superAdminSession.clear();
    setUser(null);
    setActiveTab('home');
  };

  // Signed-out visitors only see the home page; any other screen asks them to sign in first.
  const navigate = (tab: string) => {
    // The Gate Register is a separate tool: open it in a new tab.
    if (tab === 'gate-register') {
      openGateRegister();
      return;
    }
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
      />

      {/* Main Workspace Layout */}
      <div className="flex-1 flex flex-col md:flex-row">
        {/* Left Workspace Navigation Sidebar */}
        <Sidebar
          activeTab={activeTab}
          setActiveTab={navigate}
          user={user}
        />

        {/* Viewport Workspace Canvas */}
        <main className="flex-1 overflow-x-hidden">
          {/* Public Home Page - Only rendered when signed out */}
          {!user && activeTab === 'home' && (
            <HomePage
              onNavigateTab={navigate}
              onOpenQuickOutreach={() => navigate('whatsapp-suite')}
              metrics={metrics}
            />
          )}

          {/* Signed-in features (Admin / Super Admin) */}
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

              {/* Donation Receipt Generator */}
              {activeTab === 'receipt-generator' && (
                <DonationReceiptGenerator
                  onOpenWhatsAppOutreach={handleOpenWhatsAppForContact}
                />
              )}

              {/* Products & Revenue */}
              {activeTab === 'products-revenue' && (
                <ProductsAndRevenue />
              )}

              {/* Scanned project registers (Admins); Sanjeevani medical registers only for the Super Admin */}
              {activeTab === 'scanned-registers' && <ScannedRegisters isSuperAdmin={user.role === 'Super Admin'} />}

              {/* Head office registers: Super Admin only (the server also checks the session token) */}
              {activeTab === 'head-office' && user.role === 'Super Admin' && <HeadOfficeRegisters />}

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
