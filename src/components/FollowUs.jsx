import { useEffect, useRef, useState } from "react";

// swap these for your own accounts
const SOCIALS = [
  { name: "LinkedIn", badge: "in", blurb: "Career tips and job posts", url: "https://www.linkedin.com/" },
  { name: "X", badge: "X", blurb: "Quick resume advice", url: "https://x.com/" },
  { name: "Instagram", badge: "ig", blurb: "CV ideas and examples", url: "https://www.instagram.com/" },
  { name: "GitHub", badge: "gh", blurb: "Project updates", url: "https://github.com/" },
];

// flips to true the first time the element scrolls into view
function useReveal() {
  const ref = useRef(null);
  const [shown, setShown] = useState(false);     

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!("IntersectionObserver" in window)) {
      setShown(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setShown(true);
        observer.disconnect();
      }
    }, { threshold: 0.25 });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return [ref, shown];
}

export default function FollowUs() {
  const [ref, shown] = useReveal();

  return (
    <section ref={ref} className={`follow ${shown ? "visible" : ""}`}>
      <div className="follow-card">
        <h2>Liked the feedback? Follow us for more</h2>
        <p>Resume tips, interview advice and new features, straight to your feed.</p>

        <div className="social-grid">
          {SOCIALS.map((s) => (
            <a key={s.name} className="social" href={s.url} target="_blank" rel="noopener noreferrer">
              <span className="social-badge">{s.badge}</span>
              <strong>{s.name}</strong>
              <span className="blurb">{s.blurb}</span>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}
