import { BrowserRouter, Route, Routes } from "react-router-dom";
import CapcutDownloader from "./components/CapcutDownloader/CapcutDownloader";
import FacebookDownloader from "./components/FacebookDownloader/FacebookDownloader";
import InstagramDownloader from "./components/InstagramDownloader/InstagramDownloader";
import TiktokDownloader from "./components/TiktokDownloader/TiktokDownloader";
import { I18nProvider } from "./i18n/I18nContext";
import MainLayout from "./layouts/MainLayout";
import Guide from "./pages/Guide/Guide";
import Home from "./pages/Home/Home";
import NotFound from "./pages/NotFound/NotFound";

function App() {
  return (
    <I18nProvider>
      <BrowserRouter>
        <MainLayout>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/download/tiktok" element={<TiktokDownloader />} />
            <Route path="/download/facebook" element={<FacebookDownloader />} />
            <Route path="/download/instagram" element={<InstagramDownloader />} />
            <Route path="/download/capcut" element={<CapcutDownloader />} />
            <Route path="/guide" element={<Guide />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </MainLayout>
      </BrowserRouter>
    </I18nProvider>
  );
}

export default App;
