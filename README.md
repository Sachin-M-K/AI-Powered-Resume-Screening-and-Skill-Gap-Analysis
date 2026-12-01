# Resume Analyser

React + Vite app. Upload a PDF or DOCX resume, Gemini analyses it, and you get a score, section feedback and suggested changes.

## Run it

Requires Node.js 24 or newer (`nvm use` picks it up from `.nvmrc`).

```bash
npm install
cp .env.example .env     # then paste your Google AI Studio key
npm run dev
```

Get a free key at https://aistudio.google.com/apikey

## How it works

- `/` upload page with drag and drop and a loading state
- `/results` analysis page (redirects back to `/` if there is nothing to show)
- `src/services/gemini.js` sends PDFs straight to Gemini, and turns .docx into text with mammoth first

## Heads up

The key lives in the browser bundle, which is fine for learning and demos. For a real deployment, put the Gemini call behind a small backend so the key stays private.
