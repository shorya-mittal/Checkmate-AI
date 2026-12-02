import { AppProvider, useApp } from './context/AppContext';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import Toast from './components/Toast';
import DocumentAnalysisModal from './components/DocumentAnalysisModal';
import ProfileManagerModal from './components/ProfileManagerModal';

import DashboardView from './views/DashboardView';
import ProfileView from './views/ProfileView';
import DocumentsView from './views/DocumentsView';
import FormFillerView from './views/FormFillerView';
import OnlineAutomationView from './views/OnlineAutomationView';
import CompletedApplicationsView from './views/CompletedApplicationsView';
import SettingsView from './views/SettingsView';
import './App.css';

function MainLayout() {
  const { activeTab, analyzingDocument, closeDocumentAnalysis } = useApp();

  const renderActiveView = () => {
    switch (activeTab) {
      case 'dashboard':
        return <DashboardView />;
      case 'profile':
        return <ProfileView />;
      case 'documents':
        return <DocumentsView />;
      case 'form-filler':
        return <FormFillerView />;
      case 'online-automation':
        return <OnlineAutomationView />;
      case 'completed':
        return <CompletedApplicationsView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="app-main-viewport">
        <Header />
        <main className="app-main-content">
          {renderActiveView()}
        </main>
      </div>
      <Toast />
      <ProfileManagerModal />
      {analyzingDocument && (
        <DocumentAnalysisModal
          isOpen={Boolean(analyzingDocument)}
          onClose={closeDocumentAnalysis}
          targetDocument={analyzingDocument}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <MainLayout />
    </AppProvider>
  );
}
