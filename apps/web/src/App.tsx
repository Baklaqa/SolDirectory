import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './components/ui/Toast';
import { MatchModalProvider } from './context/MatchModalContext';
import MatchingWizard from './components/MatchingWizard';
import AppRoutes from './routes/AppRoutes';
import AccessibilityMenu from './components/AccessibilityMenu';
import SitePreloader from './components/SitePreloader';
import CookieConsent from './components/CookieConsent';
import ScrollToTop from './components/ScrollToTop';
import AnalyticsPageViews from './components/AnalyticsPageViews';
import './styles/global.css';
import './styles/shared.css';

export default function App() {
  return (
    <>
      <SitePreloader />
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ScrollToTop />
        <AnalyticsPageViews />
        <AuthProvider>
          <ToastProvider>
            <MatchModalProvider>
              <AppRoutes />
              <MatchingWizard />
              <AccessibilityMenu />
              <CookieConsent />
            </MatchModalProvider>
          </ToastProvider>
        </AuthProvider>
      </BrowserRouter>
    </>
  );
}