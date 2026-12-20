import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { LAUNCH_DATE } from './lib/launch';
import { MarketingLayout } from './components/MarketingLayout';
import { Analytics } from '@vercel/analytics/react';
import { Toaster } from 'sonner';
import { AnalyticsProvider } from './components/AnalyticsProvider';
import { MetaPageTracker } from './components/MetaPageTracker';
import { Sidebar } from './components/Sidebar';
import { SiteFooter } from './components/SiteFooter';
import { TermsModal } from './components/TermsModal';
import Dashboard from './pages/Dashboard';
import Catalog from './pages/Catalog';
import ProductDetails from './pages/ProductDetails';
import DesignStudio from './pages/DesignStudio';
import MyOrders from './pages/MyOrders';
import MyProducts from './pages/MyProducts';
import Wallet from './pages/Wallet';
import Order from './pages/Order';
import CheckoutSuccess from './pages/CheckoutSuccess';
import Login from './pages/Login';
import Register from './pages/Register';
import ResetPassword from './pages/ResetPassword';
import Unsubscribe from './pages/Unsubscribe';
import NewsDetails from './pages/NewsDetails';
import Onboarding from './pages/Onboarding';
import Settings from './pages/Settings';
import { AuthProvider } from './contexts/AuthContext';
import { CartProvider } from './contexts/CartContext';
import { LanguageProvider } from './i18n/LanguageContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { GuestOkRoute } from './components/GuestOkRoute';
import { AppRootRedirect } from './components/AppRootRedirect';
import { isAppHost } from './lib/site';
import { isHolidayPromoLive, writePromoCookie } from './lib/promoCode';
import { useLanguage } from './i18n/LanguageContext';
import { ProductionPauseBanner } from './components/ProductionPauseBanner';

function shouldShowAppFooter(pathname: string): boolean {
  if (pathname.startsWith('/studio/')) return false;
  if (pathname === '/checkout') return false;
  if (pathname === '/checkout/success') return false;
  if (pathname === '/onboarding') return false;
  return true;
}

function AppLayout() {
  const location = useLocation();
  const { lang } = useLanguage();
  const [termsOpen, setTermsOpen] = useState(false);

  useEffect(() => {
    if (!isHolidayPromoLive()) return;
    const coupon = new URLSearchParams(location.search).get('coupon')?.trim();
    if (coupon) writePromoCookie(coupon);
  }, [location.search]);
  const hideSidebarRoutes = ['/login', '/register', '/reset-password', '/unsubscribe', '/', '/home', '/onboarding'];
  const shouldShowSidebar = !hideSidebarRoutes.includes(location.pathname)
    && !location.pathname.startsWith('/studio/');
  const showFooter = shouldShowAppFooter(location.pathname);
  const preLaunch = !import.meta.env.DEV && new Date() < LAUNCH_DATE;

  if (preLaunch) {
    return (
      <Routes>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col bg-slate-50 pl-safe pr-safe md:pl-0 md:pr-0">
      <ProductionPauseBanner />
      <div className="flex flex-1 min-h-0 min-w-0">
        {shouldShowSidebar && <Sidebar />}
        <div className="flex-1 min-w-0 flex flex-col min-h-dvh">
        <main className={`flex-1 min-w-0 transition-all duration-300 ${shouldShowSidebar ? 'md:ml-0' : ''}`}>
          {shouldShowSidebar && (
            <div
              className="h-16 pt-safe-bar md:hidden shrink-0"
              aria-hidden="true"
            />
          )}

          <Routes>
            <Route path="/" element={<AppRootRedirect />} />
            <Route path="/home" element={<Navigate to="/dashboard" replace />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/unsubscribe" element={<Unsubscribe />} />

            {/* Open to everyone — guests design first, sign up when they save or order. */}
            <Route element={<GuestOkRoute />}>
              <Route path="/catalog" element={<Catalog />} />
              <Route path="/product/:id" element={<ProductDetails />} />
              <Route path="/studio/:id" element={<DesignStudio />} />
              <Route path="/news/:id" element={<NewsDetails />} />
            </Route>

            <Route element={<ProtectedRoute />}>
              <Route path="/onboarding" element={<Onboarding />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/orders" element={<MyOrders />} />
              <Route path="/my-products" element={<MyProducts />} />
              <Route path="/wallet" element={<Wallet />} />
              <Route path="/checkout" element={<Order />} />
              <Route path="/checkout/success" element={<CheckoutSuccess />} />
              <Route path="/settings" element={<Settings />} />
            </Route>

            <Route path="*" element={<AppRootRedirect />} />
          </Routes>
        </main>

        {showFooter && (
          <SiteFooter variant="app" onTermsClick={() => setTermsOpen(true)} />
        )}
        </div>
      </div>

      <TermsModal open={termsOpen} onClose={() => setTermsOpen(false)} lang={lang} />
      {/* App host only — marketing pages are prerendered and must hydrate identically. */}
      <Toaster position="top-center" richColors closeButton />
    </div>
  );
}

function Layout() {
  return isAppHost() ? <AppLayout /> : <MarketingLayout />;
}

function App() {
  return (
    <AuthProvider>
      <LanguageProvider>
        <CartProvider>
          <Router>
            <AnalyticsProvider />
            <MetaPageTracker />
            <Layout />
            <Analytics />
          </Router>
        </CartProvider>
      </LanguageProvider>
    </AuthProvider>
  );
}

export default App;
