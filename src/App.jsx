import { useState } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import Header from "./components/Header.jsx";
import Footer from "./components/Footer.jsx";
import FollowUs from "./components/FollowUs.jsx";
import UploadPage from "./pages/UploadPage.jsx";
import ResultPage from "./pages/ResultPage.jsx";
import { normaliseResult } from "./services/gemini.js";

// keep the last result in sessionStorage so a page refresh doesn't lose it
function loadSaved() {
  try {
    return normaliseResult(JSON.parse(sessionStorage.getItem("analysis")));
  } catch {
    return null;
  }
}

export default function App() {
  const [analysis, setAnalysis] = useState(loadSaved);

  function handleResult(data) {
    try {
      sessionStorage.setItem("analysis", JSON.stringify(data));
    } catch {
      // storage can be blocked (private mode, full quota); the result still shows, it just won't survive a refresh
    }
    setAnalysis(data);
  }

  function reset() {
    try {
      sessionStorage.removeItem("analysis");
    } catch {
      // nothing to clean up if storage is blocked
    }
    setAnalysis(null);
  }

  return (
    <div className="app-shell">
      <Header />

      <div className="app-content">
        <Routes>
          <Route path="/" element={<UploadPage onResult={handleResult} />} />
          <Route
            path="/results"
            element={analysis ? <ResultPage data={analysis} onReset={reset} /> : <Navigate to="/" replace />}
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>

      <FollowUs />
      <Footer />
    </div>
  );
}
