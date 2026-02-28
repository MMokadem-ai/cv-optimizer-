/* ============================================
   CVForge — script.js
   Gemini API Integration + App Logic
============================================ */

// ── State ──────────────────────────────────
let pdfText = '';
let activeTab = 'upload';

// ── Tab Switching ───────────────────────────
function switchTab(tab) {
  activeTab = tab;
  document.getElementById('tab-upload').classList.toggle('active', tab === 'upload');
  document.getElementById('tab-paste').classList.toggle('active', tab === 'paste');
  document.getElementById('panel-upload').classList.toggle('hidden', tab !== 'upload');
  document.getElementById('panel-paste').classList.toggle('hidden', tab !== 'paste');
}

// ── API Key Visibility ──────────────────────
function toggleKeyVisibility() {
  const input = document.getElementById('apiKey');
  const btn   = document.getElementById('toggleKey');
  if (input.type === 'password') {
    input.type = 'text';
    btn.textContent = 'Hide';
  } else {
    input.type = 'password';
    btn.textContent = 'Show';
  }
}

// ── Drag & Drop ─────────────────────────────
function handleDragOver(e) {
  e.preventDefault();
  document.getElementById('dropzone').classList.add('drag-over');
}
function handleDragLeave(e) {
  document.getElementById('dropzone').classList.remove('drag-over');
}
function handleDrop(e) {
  e.preventDefault();
  document.getElementById('dropzone').classList.remove('drag-over');
  const file = e.dataTransfer.files[0];
  if (file) processFile(file);
}
function handleFileSelect(e) {
  const file = e.target.files[0];
  if (file) processFile(file);
}

// ── PDF Processing (via PDF.js CDN) ─────────
function processFile(file) {
  if (file.type !== 'application/pdf') {
    showError('Please upload a PDF file.');
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    showError('File size must be under 10MB.');
    return;
  }

  const status = document.getElementById('file-status');
  status.classList.remove('hidden');
  status.textContent = '⏳ Reading PDF…';

  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      // Load PDF.js dynamically
      if (!window.pdfjsLib) {
        await loadScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');
        window.pdfjsLib.GlobalWorkerOptions.workerSrc =
          'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      }

      const typedArray = new Uint8Array(e.target.result);
      const pdf = await pdfjsLib.getDocument({ data: typedArray }).promise;
      let fullText = '';

      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        const pageText = content.items.map(item => item.str).join(' ');
        fullText += pageText + '\n';
      }

      pdfText = fullText.trim();
      status.textContent = `✓ ${file.name} — ${pdf.numPages} page(s) extracted`;
      status.style.color = 'var(--green)';
    } catch (err) {
      status.textContent = '✕ Failed to read PDF. Try pasting the text instead.';
      status.style.color = 'var(--red)';
      console.error('PDF error:', err);
    }
  };
  reader.readAsArrayBuffer(file);
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

// ── Build the Gemini Prompt ──────────────────
function buildPrompt(cv, jobDesc) {
  return `You are a professional CV optimization assistant and career coach.

STRICT RULES — you must follow these without exception:
1. Do NOT fabricate any experience, skills, certifications, job titles, dates, or education that is not already present in the original CV.
2. Do NOT invent new achievements, metrics, or responsibilities.
3. Only RESTRUCTURE, REWORD, CLARIFY, and HIGHLIGHT content that already exists in the CV.
4. Align terminology and phrasing with the job description keywords where truthful to do so.
5. Improve formatting and readability for ATS (Applicant Tracking Systems).
6. Do NOT make any claims or guarantees about job success.
7. Keep all content factual and verifiable from the original CV.

[JOB DESCRIPTION]
${jobDesc}

[ORIGINAL CV]
${cv}

Please provide your response in EXACTLY this format with these exact section headers:

===KEYWORD_ANALYSIS_START===
List the top 10-15 keywords/skills from the job description.
Then list which of those keywords are PRESENT in the original CV (mark as MATCHED).
Then list which are MISSING from the CV (mark as MISSING).
Format each line as: KEYWORD | MATCHED or MISSING
===KEYWORD_ANALYSIS_END===

===OPTIMIZED_CV_START===
[Write the full ATS-optimized CV here. Use clean plain-text formatting suitable for ATS systems. Use these section headers: PROFESSIONAL SUMMARY, WORK EXPERIENCE, EDUCATION, SKILLS, and any other relevant sections present in the original. Do not use tables. Use clear bullet points with - prefix.]
===OPTIMIZED_CV_END===

===COVER_LETTER_START===
[Write a professional, tailored cover letter. Start with "Dear Hiring Team," (or use the company name from the job description if available). 3-4 paragraphs. First: express interest and highlight fit. Second: connect specific experience from the CV to key job requirements. Third: show enthusiasm for the company/role. Close professionally. Sign off as "[Your Name]" since we do not know the applicant's name. Keep it under 400 words.]
===COVER_LETTER_END===`;
}

// ── Parse Gemini Response ────────────────────
function parseResponse(text) {
  const extract = (start, end) => {
    const s = text.indexOf(start);
    const e = text.indexOf(end);
    if (s === -1 || e === -1) return '';
    return text.slice(s + start.length, e).trim();
  };

  const keywords = extract('===KEYWORD_ANALYSIS_START===', '===KEYWORD_ANALYSIS_END===');
  const cv       = extract('===OPTIMIZED_CV_START===',     '===OPTIMIZED_CV_END===');
  const cl       = extract('===COVER_LETTER_START===',     '===COVER_LETTER_END===');

  return { keywords, cv, cl };
}

// ── Render Keywords ──────────────────────────
function renderKeywords(raw) {
  const lines = raw.split('\n').filter(l => l.includes('|'));
  const matched = [];
  const missing = [];

  lines.forEach(line => {
    const parts = line.split('|');
    if (parts.length < 2) return;
    const kw     = parts[0].trim().replace(/^[-*•]\s*/, '');
    const status = parts[1].trim().toUpperCase();
    if (status.includes('MATCH')) matched.push(kw);
    else missing.push(kw);
  });

  let html = '';

  if (matched.length) {
    html += `<h3>✓ Keywords Found in Your CV</h3><div class="keyword-tags">`;
    matched.forEach(k => { html += `<span class="tag matched">${escHtml(k)}</span>`; });
    html += `</div>`;
  }

  if (missing.length) {
    html += `<h3>△ Keywords Missing from Your CV</h3>
    <div class="keyword-tags">`;
    missing.forEach(k => { html += `<span class="tag missing">${escHtml(k)}</span>`; });
    html += `</div>`;
    html += `<p style="margin-top:14px;font-size:0.82rem;color:var(--text3);">
      Missing keywords were <strong style="color:var(--text2)">not added</strong> to your CV — only genuinely matching experience was highlighted.</p>`;
  }

  if (!matched.length && !missing.length) {
    html = `<p style="color:var(--text2)">${escHtml(raw)}</p>`;
  }

  document.getElementById('keywordContent').innerHTML = html;
}

function escHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

// ── Call Gemini API ──────────────────────────
async function callGemini(apiKey, prompt) {
  /*
   * SECURITY NOTE:
   * Calling the Gemini API directly from the browser exposes your API key in
   * network requests. This is acceptable for:
   *   • Personal / local use
   *   • Demo / prototype purposes
   * For production, route requests through a lightweight backend proxy, e.g.:
   *   • Cloudflare Worker   → free tier, <5 min setup
   *   • Vercel Edge Function → free tier
   *   • Express.js on Node  → self-hosted
   * The proxy receives your request, injects the server-side API key, and
   * forwards to Google's API — keeping the key out of the browser entirely.
   *
   * Example Gemini API request (this exact pattern is used below):
   *
   * const response = await fetch(
   *   `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${API_KEY}`,
   *   {
   *     method: 'POST',
   *     headers: { 'Content-Type': 'application/json' },
   *     body: JSON.stringify({
   *       contents: [{ parts: [{ text: prompt }] }],
   *       generationConfig: { temperature: 0.3, maxOutputTokens: 8192 }
   *     })
   *   }
   * );
   */

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;

  const body = {
    contents: [
      {
        parts: [{ text: prompt }]
      }
    ],
    generationConfig: {
      temperature: 0.3,        // Low temp = factual, consistent output
      maxOutputTokens: 8192,
      topP: 0.9
    },
    safetySettings: [
      { category: 'HARM_CATEGORY_HARASSMENT',        threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
      { category: 'HARM_CATEGORY_HATE_SPEECH',       threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
      { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' }
    ]
  };

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const msg = err?.error?.message || `HTTP ${res.status}`;
    throw new Error(msg);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Empty response from Gemini. Please try again.');
  return text;
}

// ── Progress simulation ──────────────────────
function animateProgress(stages) {
  let i = 0;
  const fill = document.getElementById('progressFill');
  const msg  = document.getElementById('loadingMsg');

  const step = () => {
    if (i < stages.length) {
      msg.textContent  = stages[i].msg;
      fill.style.width = stages[i].pct + '%';
      i++;
      setTimeout(step, stages[i - 1].delay || 1200);
    }
  };
  step();
}

// ── Main Generate Function ───────────────────
async function generate() {
  hideError();

  // Validate inputs
  const apiKey = document.getElementById('apiKey').value.trim();
  if (!apiKey) { showError('Please enter your Gemini API key.'); return; }

  const cvText = activeTab === 'paste'
    ? document.getElementById('cvText').value.trim()
    : pdfText;

  if (!cvText) {
    showError(activeTab === 'upload'
      ? 'Please upload your CV as a PDF first.'
      : 'Please paste your CV text.');
    return;
  }

  const jobDesc = document.getElementById('jobDesc').value.trim();
  if (!jobDesc) { showError('Please paste the job description.'); return; }

  // Hide old results
  document.getElementById('results').classList.add('hidden');

  // Show loading
  const loading = document.getElementById('loading');
  loading.classList.remove('hidden');

  const btn = document.getElementById('generateBtn');
  btn.disabled = true;

  animateProgress([
    { msg: 'Analyzing job description…',        pct: 15,  delay: 1400 },
    { msg: 'Comparing with your CV…',           pct: 35,  delay: 1600 },
    { msg: 'Optimizing for ATS compatibility…', pct: 60,  delay: 2000 },
    { msg: 'Writing cover letter…',             pct: 80,  delay: 1200 },
    { msg: 'Finalizing outputs…',               pct: 95,  delay: 800  }
  ]);

  try {
    const prompt   = buildPrompt(cvText, jobDesc);
    const response = await callGemini(apiKey, prompt);
    const parsed   = parseResponse(response);

    // Render outputs
    renderKeywords(parsed.keywords || '');
    document.getElementById('cvOutput').textContent = parsed.cv  || 'No CV output generated.';
    document.getElementById('clOutput').textContent = parsed.cl  || 'No cover letter generated.';

    // Show results
    document.getElementById('progressFill').style.width = '100%';
    document.getElementById('loadingMsg').textContent   = 'Done!';

    setTimeout(() => {
      loading.classList.add('hidden');
      const results = document.getElementById('results');
      results.classList.remove('hidden');
      results.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 500);

  } catch (err) {
    loading.classList.add('hidden');
    showError(`Gemini API error: ${err.message}`);
    console.error(err);
  } finally {
    btn.disabled = false;
  }
}

// ── Copy to Clipboard ────────────────────────
async function copyToClipboard(elementId) {
  const text = document.getElementById(elementId).textContent;
  try {
    await navigator.clipboard.writeText(text);
    // Find the copy button in the same card
    const card = document.getElementById(elementId).closest('.card');
    const btn  = card.querySelector('.btn-sm:first-child');
    const orig = btn.textContent;
    btn.textContent = '✓ Copied!';
    btn.classList.add('copied');
    setTimeout(() => {
      btn.textContent = orig;
      btn.classList.remove('copied');
    }, 1800);
  } catch {
    showError('Could not copy to clipboard. Please select and copy manually.');
  }
}

// ── Download as .txt ─────────────────────────
function downloadText(elementId, filename) {
  const text = document.getElementById(elementId).textContent;
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// ── Error Helpers ────────────────────────────
function showError(msg) {
  const box = document.getElementById('errorBox');
  document.getElementById('errorMsg').textContent = msg;
  box.classList.remove('hidden');
  box.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
function hideError() {
  document.getElementById('errorBox').classList.add('hidden');
}

// ── Enter key on API input ───────────────────
document.getElementById('apiKey').addEventListener('keydown', e => {
  if (e.key === 'Enter') document.getElementById('jobDesc').focus();
});
