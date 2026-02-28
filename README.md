# CVForge — AI-Powered CV Optimizer

> ATS-Optimized. AI-Powered. Authentically Yours.

A minimal, client-side web application that uses the **Google Gemini API** to analyze your CV against a job description and produce an ATS-optimized CV + tailored cover letter — without fabricating anything.

---

## 🚀 Live Demo / Deployment

### GitHub Pages (Zero-config)
1. Fork or clone this repository
2. Go to **Settings → Pages → Source → Deploy from branch → `main` → `/root`**
3. Your app is live at `https://<your-username>.github.io/<repo-name>/`

No build step. No dependencies. Pure HTML/CSS/JS.

---

## 📁 File Structure

```
cvforge/
├── index.html   # App shell & layout
├── style.css    # All styles (dark editorial theme)
├── script.js    # App logic + Gemini API integration
└── README.md    # This file
```

---

## 🔑 Getting a Gemini API Key

1. Visit [https://aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey)
2. Click **Create API Key**
3. Copy the key (starts with `AIza...`)
4. Paste it into the app's API Key field

The **free tier** is sufficient for personal use (Gemini 1.5 Flash).

---

## ⚠️ API Key Security

**This app runs entirely in the browser.** Your API key is:
- ✅ Never stored anywhere (no localStorage, no cookies)
- ✅ Never sent to any server other than Google's API
- ⚠️ Visible in browser DevTools network tab

### For Personal Use
Entering the key directly is acceptable. Keep the browser tab to yourself.

### For Production / Shared Deployment

Route API calls through a lightweight **backend proxy** so the key stays server-side:

#### Option A: Cloudflare Worker (Free, ~5 minutes)
```javascript
// worker.js
export default {
  async fetch(request) {
    const body = await request.json();
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_API_KEY}`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
    );
    return new Response(await response.text(), {
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }
};
```
Set `GEMINI_API_KEY` as an **Environment Variable** (secret) in the Cloudflare dashboard.

#### Option B: Vercel Edge Function
```javascript
// api/gemini.js
export default async function handler(req, res) {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(req.body) }
  );
  res.json(await response.json());
}
```

Then in `script.js`, change the `url` in `callGemini()` to point to your proxy endpoint.

---

## 🤖 AI Prompt Design

The Gemini prompt uses **strict safety constraints**:

```
STRICT RULES:
1. Do NOT fabricate experience, skills, certifications, or education
2. Do NOT invent achievements, metrics, or responsibilities
3. Only RESTRUCTURE, REWORD, CLARIFY, and HIGHLIGHT existing content
4. Align terminology with job description keywords where truthful
5. Improve ATS formatting only
6. Do NOT make guarantees about job success
7. Keep all content factual and verifiable from the original CV
```

The prompt uses **structured delimiters** for reliable parsing:
```
===KEYWORD_ANALYSIS_START=== ... ===KEYWORD_ANALYSIS_END===
===OPTIMIZED_CV_START===     ... ===OPTIMIZED_CV_END===
===COVER_LETTER_START===     ... ===COVER_LETTER_END===
```

Model: `gemini-1.5-flash` | Temperature: `0.3` (low = consistent, factual)

---

## ✨ Features

| Feature | Details |
|---|---|
| PDF Upload | Client-side extraction via PDF.js (CDN) |
| Text Paste | Direct CV text input alternative |
| Keyword Analysis | Visual matched/missing keyword tags |
| ATS-Optimized CV | Plain-text format, structured sections |
| Cover Letter | Tailored, professional, under 400 words |
| Copy & Download | One-click copy or .txt download |
| No backend required | Works entirely in the browser |

---

## 🛡️ Safety & Ethics

- **No hallucination**: Temperature set to 0.3 with explicit no-fabrication instructions
- **No fake credentials**: The prompt explicitly forbids adding skills, certs, or experience not in the original
- **No job guarantees**: The app makes no claims about hiring outcomes
- **Transparent**: Users can read exactly what was sent to Gemini (open source)

---

## 📄 License

MIT — free to use, modify, and deploy.
