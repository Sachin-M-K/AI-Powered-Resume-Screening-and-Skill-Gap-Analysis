import { useRef, useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { analyseResume } from "../services/gemini.js";

const STATUS_LINES = [
  "Reading your resume",
  "Checking structure and wording",
  "Looking for missing keywords",
  "Writing suggestions",
];       

export default function UploadPage({ onResult }) {
  const navigate = useNavigate();
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [step, setStep] = useState(0);
  const abortRef = useRef(null);
  const busyRef = useRef(false); // state updates are async, so a ref is what actually blocks a second request

  // cycle through the status lines while we wait for the API
  useEffect(() => {
    if (!loading) return;
    const timer = setInterval(() => setStep((s) => (s + 1) % STATUS_LINES.length), 2500);
    return () => clearInterval(timer);
  }, [loading]);

  async function handleFile(file) {
    if (!file || busyRef.current || loading) return;
    busyRef.current = true;
    setError("");

    setStep(0);
    setLoading(true);
    abortRef.current = new AbortController();
    try {
      const result = await analyseResume(file, abortRef.current.signal);
      onResult(result);
      navigate("/results");
    } catch (err) {
      if (err.name !== "Cancelled") setError(err.message);
      setLoading(false);
    } finally {
      busyRef.current = false;
      if (inputRef.current) inputRef.current.value = ""; // lets the same file be picked again after an error
    }
  }

  function onDrop(e) {
    e.preventDefault();
    setDragging(false);
    handleFile(e.dataTransfer.files[0]);
  }

  return (
    <main className="page upload-page">
      <h1>Find out what a recruiter sees in your resume</h1>
      <p className="lead">Drop in a PDF or Word file and get a score, a breakdown by section, and specific changes to make.</p>

      {loading ? (
        <div className="drop loading" role="status" aria-live="polite">
          <div className="spinner" />
          <p className="status">{STATUS_LINES[step]}…</p>
          <p className="hint">This usually takes 10 to 20 seconds.</p>
          <button className="link-btn" onClick={() => abortRef.current?.abort()}>Cancel</button>
        </div>
      ) : (
        <div
          className={`drop ${dragging ? "over" : ""}`}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          onClick={() => inputRef.current.click()}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current.click()}
          role="button"
          tabIndex={0}
        >
          <p className="drop-title">{dragging ? "Release to upload" : "Drag your resume here"}</p>
          <p className="hint">or click to choose a file. PDF or DOCX, up to 10 MB.</p>
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,.docx"
            hidden
            onChange={(e) => handleFile(e.target.files[0])}
          />
        </div>
      )}

      {error && <p className="error" role="alert">{error}</p>}
    </main>
  );
}
