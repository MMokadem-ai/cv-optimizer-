/* ============================================
   CV Optimizer — script.js
   Supports: Groq (llama-3.3-70b) + Google Gemini (gemini-2.0-flash)
   LinkedIn: Export PDF guide + URL extraction attempt
============================================ */

// ── State ────────────────────────────────────
let pdfText    = '';
let activeTab  = 'upload';
let activeProvider = 'groq';  // 'groq' | 'gemini'

// ── Provider Switch ───────────────────────────
function switchProvider(provider) {
  activeProvider = provider;

  document.getElementById('btn-groq').classList.toggle('active',   provider === 'groq');
  document.getElementById('btn-gemini').classList.toggle('active', provider === 'gemini');
  document.getElementById('panel-groq').classList.toggle('hidden',   provider !== 'groq');
  document.getElementById('panel-gemini').classList.toggle('hidden', provider !== 'gemini');
}

// ── Tab Switch ────────────────────────────────
function switchTab(tab) {
  activeTab = tab;
  ['upload','paste','linkedin'].forEach(function(t) {
    document.getElementById('tab-' + t).classList.toggle('active', t === tab);
    document.getElementById('panel-' + t).classList.toggle('hidden', t !== tab);
  });
}

// ── Key Visibility ────────────────────────────
function toggleVis(inputId, btn) {
  const input = document.getElementById(inputId);
  if (input.type === 'password') { input.type = 'text'; btn.textContent = 'Hide'; }
  else                           { input.type = 'password'; btn.textContent = 'Show'; }
}

// ── Drag & Drop ───────────────────────────────
function handleDragOver(e)  { e.preventDefault(); document.getElementById('dropzone').classList.add('drag-over'); }
function handleDragLeave(e) { document.getElementById('dropzone').classList.remove('drag-over'); }
function handleDrop(e) {
  e.preventDefault();
  document.getElementById('dropzone').classList.remove('drag-over');
  const file = e.dataTransfer.files[0];
  if (file) processFile(file);
}
function handleFileSelect(e) { const file = e.target.files[0]; if (file) processFile(file); }

// ── PDF Processing ────────────────────────────
function processFile(file) {
  if (file.type !== 'application/pdf') { showError('Please upload a PDF file.'); return; }
  if (file.size > 10 * 1024 * 1024)   { showError('File size must be under 10MB.'); return; }

  const status = document.getElementById('file-status');
  status.className = 'file-status';
  status.textContent = 'Reading PDF…';

  const reader = new FileReader();
  reader.onload = async function(e) {
    try {
      if (!window.pdfjsLib) {
        await loadScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');
        window.pdfjsLib.GlobalWorkerOptions.workerSrc =
          'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      }
      const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(e.target.result) }).promise;
      let text = '';
      for (let i = 1; i <= pdf.numPages; i++) {
        const page    = await pdf.getPage(i);
        const content = await page.getTextContent();
        text += content.items.map(function(x) { return x.str; }).join(' ') + '\n';
      }
      pdfText = text.trim();
      status.style.color = 'var(--green)';
      status.textContent = '✓ ' + file.name + ' — ' + pdf.numPages + ' page(s) extracted';
    } catch (err) {
      status.className = 'file-status error';
      status.textContent = '✕ Could not read PDF. Try pasting your CV text instead.';
      console.error(err);
    }
  };
  reader.readAsArrayBuffer(file);
}

function loadScript(src) {
  return new Promise(function(resolve, reject) {
    const s = document.createElement('script');
    s.src = src; s.onload = resolve; s.onerror = reject;
    document.head.appendChild(s);
  });
}

// ── LinkedIn URL Extraction ───────────────────
/*
 * NOTE: LinkedIn aggressively blocks direct scraping from browsers due to
 * CORS and authentication requirements. This function attempts to fetch
 * via a public proxy (allorigins.win) for unauthenticated public profiles.
 * For best results, always use the LinkedIn PDF export method.
 */
async function fetchLinkedIn() {
  const url    = document.getElementById('linkedinUrl').value.trim();
  const status = document.getElementById('linkedin-status');

  if (!url || !url.includes('linkedin.com/in/')) {
    showError('Please enter a valid LinkedIn profile URL (e.g. https://www.linkedin.com/in/yourname)');
    return;
  }

  status.className = 'file-status';
  status.textContent = 'Attempting to extract LinkedIn profile…';

  try {
    // Use allorigins.win as a CORS proxy to attempt fetching public LinkedIn profile
    const proxyUrl = 'https://api.allorigins.win/get?url=' + encodeURIComponent(url);
    const res = await fetch(proxyUrl);

    if (!res.ok) throw new Error('Network error');

    const data = await res.json();
    const html = data.contents || '';

    if (!html || html.length < 500) {
      throw new Error('Profile not accessible. LinkedIn requires login to view profiles.');
    }

    // Parse key info from the HTML
    const extracted = parseLinkedInHTML(html);

    if (!extracted || extracted.length < 100) {
      throw new Error('Could not extract enough profile data. Please use the PDF export method.');
    }

    // Put extracted text into the paste tab
    document.getElementById('cvText').value = extracted;
    pdfText = '';
    switchTab('paste');

    status.style.color = 'var(--green)';
    status.textContent = '✓ Profile data extracted! Review the text in the Paste tab before generating.';

  } catch (err) {
    status.className = 'file-status error';
    status.textContent = '✕ ' + err.message + ' — Please use the LinkedIn PDF export method instead.';
    console.error('LinkedIn fetch error:', err);
  }
}

function parseLinkedInHTML(html) {
  // Create a temporary DOM to parse
  const parser = new DOMParser();
  const doc    = parser.parseFromString(html, 'text/html');

  // Remove scripts, styles, nav, footer
  ['script','style','nav','footer','header'].forEach(function(tag) {
    doc.querySelectorAll(tag).forEach(function(el) { el.remove(); });
  });

  // Try to get meaningful text blocks
  const sections = [];

  // Name
  const nameEl = doc.querySelector('h1');
  if (nameEl) sections.push('NAME: ' + nameEl.textContent.trim());

  // Headline
  const headline = doc.querySelector('.top-card-layout__headline, .pv-text-details__left-panel h2');
  if (headline) sections.push('HEADLINE: ' + headline.textContent.trim());

  // Main content text
  const body = doc.body.textContent
    .replace(/\s+/g, ' ')
    .replace(/\n+/g, '\n')
    .trim();

  if (body.length > 200) {
    sections.push('\n--- PROFILE CONTENT ---\n' + body.slice(0, 8000));
  }

  return sections.join('\n');
}

// ── Build Prompt ──────────────────────────────
function buildPrompt(cv, jobDesc) {
  return 'You are a professional CV optimization assistant and career coach.\n\n' +
    'STRICT RULES:\n' +
    '1. Do NOT fabricate any experience, skills, certifications, job titles, dates, or education not already in the original CV.\n' +
    '2. Do NOT invent new achievements, metrics, or responsibilities.\n' +
    '3. Only RESTRUCTURE, REWORD, CLARIFY, and HIGHLIGHT content that already exists in the CV.\n' +
    '4. Align terminology with job description keywords only where truthful.\n' +
    '5. Improve ATS formatting and readability.\n' +
    '6. Do NOT make any claims or guarantees about job success.\n' +
    '7. Keep all content factual and verifiable from the original CV.\n\n' +
    '[JOB DESCRIPTION]\n' + jobDesc + '\n\n' +
    '[ORIGINAL CV]\n' + cv + '\n\n' +
    'Respond in EXACTLY this format:\n\n' +
    '===KEYWORD_ANALYSIS_START===\n' +
    'List top 10-15 keywords from the job description.\n' +
    'Format each line as: KEYWORD | MATCHED or MISSING\n' +
    '===KEYWORD_ANALYSIS_END===\n\n' +
    '===OPTIMIZED_CV_START===\n' +
    '[Full ATS-optimized CV. Plain text. Sections: PROFESSIONAL SUMMARY, WORK EXPERIENCE, EDUCATION, SKILLS. Bullets with - prefix.]\n' +
    '===OPTIMIZED_CV_END===\n\n' +
    '===COVER_LETTER_START===\n' +
    '[Professional tailored cover letter. Dear Hiring Team, or company name. 3-4 paragraphs. Sign off as [Your Name]. Under 400 words.]\n' +
    '===COVER_LETTER_END===';
}

// ── Parse Response ────────────────────────────
function parseResponse(text) {
  function extract(start, end) {
    const s = text.indexOf(start);
    const e = text.indexOf(end);
    if (s === -1 || e === -1) return '';
    return text.slice(s + start.length, e).trim();
  }
  return {
    keywords: extract('===KEYWORD_ANALYSIS_START===', '===KEYWORD_ANALYSIS_END==='),
    cv:       extract('===OPTIMIZED_CV_START===',     '===OPTIMIZED_CV_END==='),
    cl:       extract('===COVER_LETTER_START===',     '===COVER_LETTER_END===')
  };
}

// ── Render Keywords ───────────────────────────
function renderKeywords(raw) {
  const matched = [], missing = [];
  raw.split('\n').filter(function(l) { return l.includes('|'); }).forEach(function(line) {
    const parts = line.split('|');
    if (parts.length < 2) return;
    const kw = parts[0].trim().replace(/^[-*•\d.]\s*/, '');
    if (parts[1].trim().toUpperCase().includes('MATCH')) matched.push(kw);
    else missing.push(kw);
  });

  let html = '';
  if (matched.length) {
    html += '<h3>Keywords Found in Your CV</h3><div class="keyword-tags">';
    matched.forEach(function(k) { html += '<span class="tag matched">' + escHtml(k) + '</span>'; });
    html += '</div>';
  }
  if (missing.length) {
    html += '<h3>Keywords Missing from Your CV</h3><div class="keyword-tags">';
    missing.forEach(function(k) { html += '<span class="tag missing">' + escHtml(k) + '</span>'; });
    html += '</div>';
    html += '<p style="margin-top:14px;font-size:0.82rem;color:var(--text3);">Missing keywords were <strong style="color:var(--text2)">not added</strong> to your CV — only genuinely matching experience was highlighted.</p>';
  }
  if (!matched.length && !missing.length) html = '<p style="color:var(--text2)">' + escHtml(raw) + '</p>';
  document.getElementById('keywordContent').innerHTML = html;
}

function escHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

// ── Call Groq ─────────────────────────────────
/*
 * Groq API — OpenAI-compatible, free tier
 * Docs: https://console.groq.com/docs/openai
 * Key:  https://console.groq.com/keys
 */
async function callGroq(apiKey, prompt) {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + apiKey
    },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      messages: [
        { role: 'system', content: 'You are a professional CV optimization assistant. Never fabricate experience, skills, certifications, or any information not in the original CV.' },
        { role: 'user',   content: prompt }
      ],
      temperature: 0.3,
      max_tokens: 8192,
      top_p: 0.9
    })
  });
  if (!res.ok) {
    const err = await res.json().catch(function() { return {}; });
    throw new Error((err.error && err.error.message) ? err.error.message : 'Groq HTTP ' + res.status);
  }
  const data = await res.json();
  const text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
  if (!text) throw new Error('Empty response from Groq. Please try again.');
  return text;
}

// ── Call Gemini ───────────────────────────────
/*
 * Google Gemini API
 * Docs: https://ai.google.dev/gemini-api/docs
 * Key:  https://aistudio.google.com/app/apikey
 */
async function callGemini(apiKey, prompt) {
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=' + apiKey;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.3, maxOutputTokens: 8192, topP: 0.9 },
      safetySettings: [
        { category: 'HARM_CATEGORY_HARASSMENT',        threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
        { category: 'HARM_CATEGORY_HATE_SPEECH',       threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
        { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' }
      ]
    })
  });
  if (!res.ok) {
    const err = await res.json().catch(function() { return {}; });
    throw new Error((err.error && err.error.message) ? err.error.message : 'Gemini HTTP ' + res.status);
  }
  const data = await res.json();
  const text = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts[0] && data.candidates[0].content.parts[0].text;
  if (!text) throw new Error('Empty response from Gemini. Please try again.');
  return text;
}

// ── Router ────────────────────────────────────
async function callAI(prompt) {
  if (activeProvider === 'groq') {
    const key = document.getElementById('apiKeyGroq').value.trim();
    if (!key) throw new Error('Please enter your Groq API key.');
    return callGroq(key, prompt);
  } else {
    const key = document.getElementById('apiKeyGemini').value.trim();
    if (!key) throw new Error('Please enter your Gemini API key.');
    return callGemini(key, prompt);
  }
}

// ── Progress ──────────────────────────────────
function animateProgress(stages) {
  let i = 0;
  const fill = document.getElementById('progressFill');
  const msg  = document.getElementById('loadingMsg');
  function step() {
    if (i < stages.length) {
      msg.textContent  = stages[i].msg;
      fill.style.width = stages[i].pct + '%';
      i++;
      setTimeout(step, stages[i-1].delay || 1200);
    }
  }
  step();
}

// ── Main Generate ─────────────────────────────
async function generate() {
  hideError();

  const cvText = activeTab === 'paste'
    ? document.getElementById('cvText').value.trim()
    : pdfText;

  if (!cvText) {
    showError(activeTab === 'upload'
      ? 'Please upload your CV as a PDF first.'
      : activeTab === 'linkedin'
      ? 'Please extract your LinkedIn profile or switch to Upload PDF.'
      : 'Please paste your CV text.');
    return;
  }

  const jobDesc = document.getElementById('jobDesc').value.trim();
  if (!jobDesc) { showError('Please paste the job description.'); return; }

  // Validate API key early
  const keyId = activeProvider === 'groq' ? 'apiKeyGroq' : 'apiKeyGemini';
  if (!document.getElementById(keyId).value.trim()) {
    showError('Please enter your ' + (activeProvider === 'groq' ? 'Groq' : 'Gemini') + ' API key.');
    return;
  }

  document.getElementById('results').classList.add('hidden');
  document.getElementById('loading').classList.remove('hidden');
  document.getElementById('progressFill').style.width = '0%';
  document.getElementById('generateBtn').disabled = true;

  animateProgress([
    { msg: 'Analyzing job description…',        pct: 15, delay: 1400 },
    { msg: 'Comparing with your CV…',           pct: 35, delay: 1600 },
    { msg: 'Optimizing for ATS compatibility…', pct: 60, delay: 2000 },
    { msg: 'Writing cover letter…',             pct: 80, delay: 1200 },
    { msg: 'Finalizing outputs…',               pct: 95, delay: 800  }
  ]);

  try {
    const response = await callAI(buildPrompt(cvText, jobDesc));
    const parsed   = parseResponse(response);

    renderKeywords(parsed.keywords || '');
    document.getElementById('cvOutput').textContent = parsed.cv || 'No CV output generated.';
    document.getElementById('clOutput').textContent = parsed.cl || 'No cover letter generated.';

    document.getElementById('progressFill').style.width = '100%';
    document.getElementById('loadingMsg').textContent   = 'Done!';

    setTimeout(function() {
      document.getElementById('loading').classList.add('hidden');
      const results = document.getElementById('results');
      results.classList.remove('hidden');
      results.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 500);

  } catch (err) {
    document.getElementById('loading').classList.add('hidden');
    showError((activeProvider === 'groq' ? 'Groq' : 'Gemini') + ' API error: ' + err.message);
    console.error(err);
  } finally {
    document.getElementById('generateBtn').disabled = false;
  }
}

// ── Clipboard & Download ──────────────────────
async function copyToClipboard(elementId) {
  try {
    await navigator.clipboard.writeText(document.getElementById(elementId).textContent);
    const btn = document.getElementById(elementId).closest('.card').querySelector('.btn-sm:first-child');
    const orig = btn.textContent;
    btn.textContent = 'Copied!';
    btn.classList.add('copied');
    setTimeout(function() { btn.textContent = orig; btn.classList.remove('copied'); }, 1800);
  } catch (e) { showError('Could not copy. Please select and copy manually.'); }
}

function downloadText(elementId, filename) {
  const blob = new Blob([document.getElementById(elementId).textContent], { type: 'text/plain;charset=utf-8' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

// ── Errors ────────────────────────────────────
function showError(msg) {
  const box = document.getElementById('errorBox');
  document.getElementById('errorMsg').textContent = msg;
  box.classList.remove('hidden');
  box.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
function hideError() { document.getElementById('errorBox').classList.add('hidden'); }
