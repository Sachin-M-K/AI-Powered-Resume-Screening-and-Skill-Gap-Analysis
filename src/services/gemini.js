import mammoth from "mammoth/mammoth.browser.js";

const API_KEY = import.meta.env.VITE_GEMINI_API_KEY;
const MODEL = import.meta.env.VITE_GEMINI_MODEL || "gemini-2.5-flash";
const TIMEOUT_MS = Number(import.meta.env.VITE_ANALYSE_TIMEOUT_MS) || 60000;
const MAX_RETRIES = 3; // so up to 4 attempts in total
const RETRY_BASE_MS = Number(import.meta.env.VITE_RETRY_BASE_MS) || 1000;
const RETRY_STATUSES = new Set([429, 500, 502, 503, 504]);
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

export const MAX_FILE_SIZE = 10 * 1024 * 1024; // Gemini's inline limit is 20 MB after base64, so this is safe
const MAX_TEXT_CHARS = 50000; // a resume never needs more than this
const MIN_TEXT_CHARS = 50;

const PROMPT = `You are an experienced recruiter and resume coach. Read the resume and reply with JSON only, in exactly this shape:
{
  "name": "candidate name or 'Candidate'",
  "headline": "one line describing their profile",
  "score": 0-100 overall resume quality,
  "summary": "2-3 sentence honest overview",
  "skills": ["skills found in the resume"],
  "strengths": ["what is working well"],
  "weaknesses": ["what is holding it back"],
  "sections": [{ "name": "Summary | Experience | Education | Skills | Projects | Formatting", "rating": 0-10, "feedback": "short feedback" }],
  "suggestions": [{ "area": "where to change", "issue": "what is wrong", "fix": "a concrete rewrite or action", "priority": "high | medium | low" }],
  "missingKeywords": ["keywords that ATS systems or recruiters would expect"]
}
Be specific and quote the resume where useful. Do not invent experience that is not there.
If the document is not a resume, return {"error": "not_a_resume"}.`;

/* ---------- cancelling ---------- */

function cancelledError() {
  const err = new Error("Cancelled");
  err.name = "Cancelled";
  return err;
}

function throwIfCancelled(signal) {
  if (signal?.aborted) throw cancelledError();
}

/* ---------- file checks ---------- */

async function readBytes(blob, signal) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  throwIfCancelled(signal);
  return bytes;
}

const latin1 = (bytes) => new TextDecoder("latin1").decode(bytes);

async function checkPdf(file, signal) {
  const head = latin1(await readBytes(file.slice(0, 2048), signal));
  const tail = latin1(await readBytes(file.slice(Math.max(0, file.size - 2048)), signal));

  if (!head.includes("%PDF-")) {
    throw new Error("This file isn't a real PDF (it may have been renamed from another format).");
  }
  if (!tail.includes("%%EOF")) {
    throw new Error("This PDF looks damaged or incomplete. Try exporting it again from the original app.");
  }
  if (head.includes("/Encrypt") || tail.includes("/Encrypt")) {
    throw new Error("This PDF is password-protected. Remove the password (or save a copy without protection) and try again.");
  }
}

async function checkDocx(file, signal) {
  const [a, b, c, d] = await readBytes(file.slice(0, 4), signal);
  // .docx is a zip file, which always starts with "PK\x03\x04"
  if (!(a === 0x50 && b === 0x4b && c === 0x03 && d === 0x04)) {
    throw new Error("This file isn't a real .docx document (it may have been renamed from another format).");
  }
}

function readAsBase64(file, signal) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    const stop = () => reader.abort();
    signal?.addEventListener("abort", stop, { once: true });

    reader.onload = () => {
      signal?.removeEventListener("abort", stop);
      resolve(reader.result.split(",")[1]);
    };
    reader.onerror = () => reject(new Error("Could not read the file."));
    reader.onabort = () => reject(cancelledError());
    reader.readAsDataURL(file);
  });
}

// PDFs go to Gemini as they are, Word files get turned into plain text first
async function buildParts(file, signal) {
  if (!file.size) throw new Error("That file is empty.");
  if (file.size > MAX_FILE_SIZE) throw new Error("That file is over 10 MB. Try a smaller one.");

  const name = file.name.toLowerCase();

  if (name.endsWith(".pdf")) {
    await checkPdf(file, signal);
    const data = await readAsBase64(file, signal);
    return [{ inline_data: { mime_type: "application/pdf", data } }, { text: PROMPT }];
  }

  if (name.endsWith(".docx")) {
    await checkDocx(file, signal);
    const arrayBuffer = await file.arrayBuffer();
    throwIfCancelled(signal);

    let text = "";
    try {
      ({ value: text } = await mammoth.extractRawText({ arrayBuffer }));
    } catch {
      throw new Error("We couldn't open that Word file. It may be damaged.");
    }
    throwIfCancelled(signal); // mammoth can't be interrupted, so we check as soon as it finishes

    text = text.trim();
    if (text.length < MIN_TEXT_CHARS) throw new Error("That Word file has almost no text in it.");
    return [{ text: `${PROMPT}\n\nRESUME TEXT:\n${text.slice(0, MAX_TEXT_CHARS)}` }];
  }

  throw new Error("Please upload a PDF or a .docx file. Old .doc files aren't supported, save it as .docx first.");
}

/* ---------- API errors ---------- */

function messageForStatus(status, apiMessage = "") {
  if (status === 429) return "The AI quota has been used up for now. Please try again in a few minutes, or check your Google AI Studio usage limits.";
  if (status === 401 || status === 403) return "The API key was rejected. Check VITE_GEMINI_API_KEY in your .env file.";
  if (status === 404) return "That Gemini model isn't available. Check VITE_GEMINI_MODEL in your .env file.";
  if (status === 400) {
    if (/api key/i.test(apiMessage)) return "The API key isn't valid. Check VITE_GEMINI_API_KEY in your .env file.";
    return "Gemini couldn't process this file. It may be damaged, protected or too complex.";
  }
  if (status >= 500) return "Google's AI service is busy right now. Please try again in a moment.";
  return apiMessage || `Request failed (${status}).`;
}

/* ---------- make sure the AI answer can never crash the UI ---------- */

function toText(value) {
  if (value == null) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map(toText).filter(Boolean).join(", ");
  if (typeof value === "object") return Object.values(value).map(toText).filter(Boolean).join(" - ");
  return "";
}

function toList(value) {
  const arr = Array.isArray(value) ? value : value ? [value] : [];
  return arr.map(toText).filter(Boolean);
}

function toObjects(value) {
  return (Array.isArray(value) ? value : []).filter((v) => v && typeof v === "object" && !Array.isArray(v));
}

function toNumber(value, min, max) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : 0;
}

export function normaliseResult(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;

  const priority = (p) => (["high", "medium", "low"].includes(toText(p).toLowerCase()) ? toText(p).toLowerCase() : "medium");

  return {
    name: toText(raw.name) || "Your resume",
    headline: toText(raw.headline),
    score: toNumber(raw.score, 0, 100),
    summary: toText(raw.summary),
    skills: toList(raw.skills),
    strengths: toList(raw.strengths),
    weaknesses: toList(raw.weaknesses),
    missingKeywords: toList(raw.missingKeywords),
    sections: toObjects(raw.sections).map((s) => ({
      name: toText(s.name) || "Section",
      rating: toNumber(s.rating, 0, 10),
      feedback: toText(s.feedback),
    })),
    suggestions: toObjects(raw.suggestions).map((s) => ({
      area: toText(s.area) || "General",
      issue: toText(s.issue),
      fix: toText(s.fix),
      priority: priority(s.priority),
    })),
  };
}

/* ---------- network: one attempt, then retries ---------- */

// waits, but wakes up straight away if the user cancels
function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    function onAbort() {
      clearTimeout(timer);
      reject(cancelledError());
    }
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function callGemini(body, signal) {
  throwIfCancelled(signal);

  const controller = new AbortController();
  const onCancel = () => controller.abort("cancelled");
  signal?.addEventListener("abort", onCancel, { once: true });
  const timer = setTimeout(() => controller.abort("timeout"), TIMEOUT_MS);

  try {
    return await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": API_KEY },
      body,
      signal: controller.signal,
    });
  } catch {
    if (controller.signal.reason === "cancelled") throw cancelledError();
    if (controller.signal.reason === "timeout") {
      throw new Error("The analysis is taking too long. Please try again, or use a shorter resume.");
    }
    throw new Error("Couldn't reach the AI service. Check your internet connection and try again.");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onCancel);
  }
}

// exponential backoff: 1s, 2s, 4s (plus a little jitter), or whatever Retry-After asks for
function retryDelay(res, attempt) {
  const asked = Number(res.headers?.get?.("retry-after"));
  if (asked > 0) return Math.min(asked * 1000, 10000);
  return RETRY_BASE_MS * 2 ** attempt + Math.random() * RETRY_BASE_MS * 0.3;
}

async function requestWithRetry(body, signal) {
  for (let attempt = 0; ; attempt++) {
    const res = await callGemini(body, signal);
    if (res.ok || !RETRY_STATUSES.has(res.status) || attempt >= MAX_RETRIES) return res;
    await wait(retryDelay(res, attempt), signal);
  }
}

/* ---------- main call ---------- */

export async function analyseResume(file, signal) {
  if (!API_KEY) {
    throw new Error("Missing API key. Add VITE_GEMINI_API_KEY to your .env file and restart the dev server.");
  }
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new Error("You're offline. Check your internet connection and try again.");
  }
  throwIfCancelled(signal);

  const parts = await buildParts(file, signal);
  throwIfCancelled(signal);

  const body = JSON.stringify({
    contents: [{ parts }],
    generationConfig: { responseMimeType: "application/json", temperature: 0.4 },
  });
  const res = await requestWithRetry(body, signal);

  if (!res.ok) {
    const info = await res.json().catch(() => ({}));
    throw new Error(messageForStatus(res.status, info?.error?.message));
  }

  const json = await res.json().catch(() => null);
  if (json?.promptFeedback?.blockReason) {
    throw new Error("Gemini declined to read this document. Try a different file.");
  }

  const text = json?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
  if (!text.trim()) throw new Error("The AI sent back an empty answer. Please try again.");

  let parsed;
  try {
    parsed = JSON.parse(text.replace(/```json|```/g, "").trim());
  } catch {
    throw new Error("The AI reply wasn't readable. Please try again.");
  }

  if (parsed?.error === "not_a_resume") {
    throw new Error("That doesn't look like a resume. Please upload your CV or resume.");
  }

  const result = normaliseResult(parsed);
  if (!result || (!result.summary && !result.suggestions.length && !result.sections.length)) {
    throw new Error("The AI reply was incomplete. Please try again.");
  }
  return result;
}
