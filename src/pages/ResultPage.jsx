import { useNavigate } from "react-router-dom";

function ScoreRing({ score }) {
  const value = Math.max(0, Math.min(100, Number(score) || 0));
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const tone = value >= 75 ? "good" : value >= 50 ? "okay" : "poor";    

  return (
    <div className={`ring ${tone}`}>
      <svg viewBox="0 0 120 120" width="140" height="140" aria-hidden="true">
        <circle cx="60" cy="60" r={radius} className="ring-bg" />
        <circle
          cx="60" cy="60" r={radius}
          className="ring-fg"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - value / 100)}
          transform="rotate(-90 60 60)"
        />
      </svg>
      <div className="ring-text"><strong>{value}</strong><span>out of 100</span></div>
    </div>
  );
}

function List({ title, items, tone }) {
  if (!items?.length) return null;
  return (
    <section className={`panel ${tone || ""}`}>
      <h2>{title}</h2>
      <ul>{items.map((item, i) => <li key={i}>{item}</li>)}</ul>
    </section>
  );
}

export default function ResultPage({ data, onReset }) {
  const navigate = useNavigate();

  function analyseAnother() {
    onReset();
    navigate("/");
  }

  return (
    <main className="page result-page">
      <header className="result-head">
        <div>
          <h1>{data.name || "Your resume"}</h1>
          {data.headline && <p className="lead">{data.headline}</p>}
          <p className="summary">{data.summary}</p>
        </div>
        <ScoreRing score={data.score} />
      </header>

      <div className="two-col">
        <List title="What's working" items={data.strengths} tone="green" />
        <List title="What's holding it back" items={data.weaknesses} tone="amber" />
      </div>

      {data.skills?.length > 0 && (
        <section className="panel">
          <h2>Skills we found</h2>
          <div className="chips">{data.skills.map((s) => <span key={s} className="chip">{s}</span>)}</div>
        </section>
      )}

      {data.sections?.length > 0 && (
        <section className="panel">
          <h2>Section by section</h2>
          {data.sections.map((s) => (
            <div key={s.name} className="section-row">
              <div className="section-top">
                <strong>{s.name}</strong>
                <span>{s.rating}/10</span>
              </div>
              <div className="bar"><div style={{ width: `${(Number(s.rating) || 0) * 10}%` }} /></div>
              <p>{s.feedback}</p>
            </div>
          ))}
        </section>
      )}

      {data.suggestions?.length > 0 && (
        <section className="panel">
          <h2>Changes to make</h2>
          {data.suggestions.map((s, i) => (
            <article key={i} className={`suggestion ${(s.priority || "").toLowerCase()}`}>
              <h3>{s.area} <small>{s.priority} priority</small></h3>
              <p><b>Problem:</b> {s.issue}</p>
              <p><b>Try this:</b> {s.fix}</p>
            </article>
          ))}
        </section>
      )}

      {data.missingKeywords?.length > 0 && (
        <section className="panel">
          <h2>Keywords worth adding</h2>
          <div className="chips">{data.missingKeywords.map((k) => <span key={k} className="chip add">{k}</span>)}</div>
        </section>
      )}

      <button className="btn" onClick={analyseAnother}>Analyse another resume</button>
    </main>
  );
}
