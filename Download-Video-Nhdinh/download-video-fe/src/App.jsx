import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import ErrorBoundary from "./components/ErrorBoundary/ErrorBoundary";
import { I18nProvider } from "./i18n/I18nContext";
import MainLayout from "./layouts/MainLayout";

const Home = lazy(() => import("./pages/Home/Home"));
const PlatformDownloader = lazy(() =>
  import("./components/DownloaderShell/PlatformDownloader")
);
const Guide = lazy(() => import("./pages/Guide/Guide"));
const AdminAnalytics = lazy(() => import("./pages/Admin/AdminAnalytics"));
const NotFound = lazy(() => import("./pages/NotFound/NotFound"));

function RouteFallback() {
  return (
    <div
      className="ts-wrap ts-route-fallback"
      aria-busy="true"
      aria-label="Loading"
    />
  );
}

function App() {
  return (
    <I18nProvider>
      <BrowserRouter>
        <MainLayout>
          <ErrorBoundary>
            <Suspense fallback={<RouteFallback />}>
              <Routes>
                <Route path="/" element={<Home />} />
                <Route
                  path="/download/tiktok"
                  element={<PlatformDownloader platformId="tiktok" />}
                />
                <Route
                  path="/download/facebook"
                  element={<PlatformDownloader platformId="facebook" />}
                />
                <Route
                  path="/download/instagram"
                  element={<PlatformDownloader platformId="instagram" />}
                />
                <Route
                  path="/download/capcut"
                  element={<PlatformDownloader platformId="capcut" />}
                />
                <Route
                  path="/download/youtube"
                  element={<PlatformDownloader platformId="youtube" />}
                />
                <Route path="/guide" element={<Guide />} />
                <Route path="/admin" element={<AdminAnalytics />} />
                <Route path="/admin/analytics" element={<AdminAnalytics />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </ErrorBoundary>
        </MainLayout>
      </BrowserRouter>
    </I18nProvider>
  );
}

export default App;
