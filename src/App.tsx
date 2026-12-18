import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppLayout } from './layouts/AppLayout';
import { PublicLayout } from './layouts/PublicLayout';
import { RequireAdmin, RequireAuth } from './components/Guards';
import { Spinner } from './components/ui';
import Landing from './pages/Landing';

const Auth = lazy(() => import('./pages/Auth'));
const Onboarding = lazy(() => import('./pages/Onboarding'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Scanner = lazy(() => import('./pages/Scanner'));
const Catalog = lazy(() => import('./pages/Catalog'));
const StyleDetail = lazy(() => import('./pages/StyleDetail'));
const Studio = lazy(() => import('./pages/Studio'));
const Recommendations = lazy(() => import('./pages/Recommendations'));
const History = lazy(() => import('./pages/History'));
const Favourites = lazy(() => import('./pages/Favourites'));
const Settings = lazy(() => import('./pages/Settings'));
const Credits = lazy(() => import('./pages/Credits'));
const AdminPayments = lazy(() => import('./pages/admin/AdminPayments'));
const Privacy = lazy(() => import('./pages/Privacy'));
const NotFound = lazy(() => import('./pages/NotFound'));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'));
const AdminOverview = lazy(() => import('./pages/admin/AdminOverview'));
const AdminUsers = lazy(() => import('./pages/admin/AdminUsers'));
const AdminHairstyles = lazy(() => import('./pages/admin/AdminHairstyles'));
const AdminCategories = lazy(() => import('./pages/admin/AdminCategories'));
const AdminSettings = lazy(() => import('./pages/admin/AdminSettings'));
const AdminReports = lazy(() => import('./pages/admin/AdminReports'));

function ScrollTop() {
  const { pathname } = useLocation();
  // Braces matter: newer browsers return a promise from scrollTo, and React would try to call it as a cleanup.
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

const Fallback = () => <div className="grid min-h-[50vh] place-items-center"><Spinner className="size-7" /></div>;

export default function App() {
  return (
    <>
      <ScrollTop />
      <Suspense fallback={<Fallback />}>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route path="/" element={<Landing />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/privacy" element={<Privacy />} />
          </Route>
          <Route path="/onboarding" element={<RequireAuth><Onboarding /></RequireAuth>} />
          <Route path="/app" element={<AppLayout />}>
            <Route index element={<RequireAuth><Dashboard /></RequireAuth>} />
            {/* Scanner and catalogue are usable signed-out; saving needs an account. */}
            <Route path="scan" element={<Scanner />} />
            <Route path="styles" element={<Catalog />} />
            <Route path="styles/:slug" element={<StyleDetail />} />
            <Route path="studio" element={<RequireAuth><Studio /></RequireAuth>} />
            <Route path="colour" element={<RequireAuth><Studio mode="colour" /></RequireAuth>} />
            <Route path="recommendations" element={<Recommendations />} />
            <Route path="history" element={<RequireAuth><History /></RequireAuth>} />
            <Route path="favourites" element={<RequireAuth><Favourites /></RequireAuth>} />
            <Route path="settings" element={<RequireAuth><Settings /></RequireAuth>} />
            <Route path="credits" element={<RequireAuth><Credits /></RequireAuth>} />
          </Route>
          <Route path="/admin" element={<RequireAdmin><AdminLayout /></RequireAdmin>}>
            <Route index element={<AdminOverview />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="hairstyles" element={<AdminHairstyles />} />
            <Route path="categories" element={<AdminCategories />} />
            <Route path="settings" element={<AdminSettings />} />
            <Route path="reports" element={<AdminReports />} />
            <Route path="payments" element={<AdminPayments />} />
          </Route>
          <Route path="/home" element={<Navigate to="/" replace />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </>
  );
}
