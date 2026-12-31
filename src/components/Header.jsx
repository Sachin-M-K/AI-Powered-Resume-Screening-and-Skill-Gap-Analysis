import { Link } from "react-router-dom";

export default function Header() {
  return (
    <header className="site-header">
      <div className="header-inner">
        <Link to="/" className="brand">
          <span className="logo-mark">RA</span>
          Resume Analyser      
        </Link>

        <nav className="nav">
          <span className="nav-note">Free AI resume check</span>
          <Link to="/" className="nav-cta">Analyse a resume</Link>
        </nav>
      </div>
    </header>
  );
}
