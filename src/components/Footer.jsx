import { Link } from "react-router-dom";

export default function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div>
          <Link to="/" className="brand">
            <span className="logo-mark">RA</span>
            Resume Analyser
          </Link>
          <p>Get a score, section-by-section feedback and clear suggestions to make your resume stronger.</p>
        </div>

        <div className="footer-links">
          <strong>Good to know</strong>
          <span>Your file is sent to Google's Gemini API to be analysed.</span>
          <span>Results stay in your browser tab and are cleared when you close it.</span>
        </div>
      </div>

      <div className="footer-bottom">
        <span>© {year} Resume Analyser</span>
        <span>AI feedback is a guide, not a guarantee of getting hired.</span>
      </div>
    </footer>
  );
}
