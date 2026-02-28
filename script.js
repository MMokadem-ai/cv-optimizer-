/* ============================================
   CVForge — script.js
   Groq API Integration (Free) + App Logic
   Model: llama-3.3-70b-versatile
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

// ── Drag and Drop ───────────────────────────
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

// ── PDF Processing ───────────────────────────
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
  status.textContent = 'Reading PDF...';
  status.style.color = '';

  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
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
        fullText += content.items.map(item => item.str).join(' ') + '\n';
      }
      pdfText = fullText.trim();
      status.textContent = file.name + ' — ' + pdf.numPages + ' page(s) extracted';
      status.style.color = 'var(--green)';
    } catch (err) {
      status.textContent = 'Failed to read PDF. Try pasting the text instead.';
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

// ── Build Prompt ─────────────────────────────
function buildPrompt(cv, jobDesc) {
  return 'You are a professional CV optimization assistant and career coach.\n\nSTRICT RULES:\n1. Do NOT fabricate any experience, skills, certifications, job titles, dates, or education not already in the original CV.\n2. Do NOT invent new achievements, metrics, or responsibilities.\n3. Only RESTRUCTURE, REWORD, CLARIFY, and HIGHLIGHT content that already exists in the CV.\n4. Align terminology with job description keywords only where truthful.\n5. Improve ATS formatting and readability.\n6. Do NOT make any claims or guarantees about job success.\n7. Keep all content factual and verifiable from the original CV.\n\n[JOB DESCRIPTION]\n' + jobDesc + '\n\n[ORIGINAL CV]\n' + cv + '\n\nPlease provide your response in EXACTLY this format:\n\n===KEYWORD_ANALYSIS_START===\nList the top 10-15 keywords/skills from the job description.\nFormat each line as: KEYWORD | MATCHED or MISSING\n===KEYWORD_ANALYSIS_END===\n\n===OPTIMIZED_CV_START===\n[Full ATS-optimized CV in clean plain-text. Section headers: PROFESSIONAL SUMMARY, WORK EXPERIENCE, EDUCATION, SKILLS. Bullet points with - prefix.]\n===OPTIMIZED_CV_END===\n\n===COVER_LETTER_START===\n[Professional tailored cover letter. Start with Dear Hiring Team, or company name if available. 3-4 paragraphs. Sign off as [Your Name]. Under 400 words.]\n===COVER_LETTER_END===';
}

// ── Parse Response ───────────────────────────
function parseResponse(text) {
  const extract = function(start, end) {
    const s = text.indexOf(start);
    const e = text.indexOf(end);
    if (s === -1 || e === -1) return '';
    return text.slice(s + start.length, e).trim();
  };
  return {
    keywords: extract('===KEYWORD_ANALYSIS_START===', '===KEYWORD_ANALYSIS_END==='),
    cv:       extract('===OPTIMIZED_CV_START===',     '===OPTIMIZED_CV_END==='),
    cl:       extract('===COVER_LETTER_START===',     '===COVER_LETTER_END===')
  };
}

// ── Render Keywords ──────────────────────────
function renderKeywords(raw) {
  const lines = raw.split('\n').filter(function(l) { return l.includes('|'); });
  const matched = [];
  const missing = [];

  lines.forEach(function(line) {
    const parts = line.split('|');
    if (parts.length < 2) return;
    const kw     = parts[0].trim().replace(/^[-*•\d.]\s*/, '');
    const status = parts[1].trim().toUpperCase();
    if (status.includes('MATCH')) matched.push(kw);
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
  if (!matched.length && !missing.length) {
    html = '<p style="color:var(--text2)">' + escHtml(raw) + '</p>';
  }

  document.getElementById('keywordContent').innerHTML = html;
}

function escHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

// ── Call Groq API ────────────────────────────
/*
 * Groq API — OpenAI-compatible, free tier available
 * Get your key at: https://console.groq.com/keys
 * Model used: llama-3.3-70b-versatile
 *
 * SECURITY NOTE:
 * The API key is sent directly from the browser and is visible in DevTools.
 * This is acceptable for personal use. For a public/shared deployment,
 * proxy requests through a Cloudflare Worker or Vercel Edge Function so
 * the key stays server-side and out of the browser entirely.
 *
 * Example Groq API request (OpenAI-compatible):
 *
 *   fetch('https://api.groq.com/openai/v1/chat/completions', {
 *     method: 'POST',
 *     headers: {
 *       'Content-Type': 'application/json',
 *       'Authorization': 'Bearer ' + API_KEY
 *     },
 *     body: JSON.stringify({
 *       model: 'llama-3.3-70b-versatile',
 *       messages: [
 *         { role: 'system', content: 'You are a CV optimization assistant...' },
 *         { role: 'user', content: prompt }
 *       ],
 *       temperature: 0.3,
 *       max_tokens: 8192
 *     })
 *   });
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
        {
          role: 'system',
          content: 'You are a professional CV optimization assistant. You must never fabricate experience, skills, certifications, education, or any information not explicitly present in the original CV. Only restructure, reword, and highlight existing content.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      temperature: 0.3,
      max_tokens: 8192,
      top_p: 0.9
    })
  });

  if (!res.ok) {
    const err = await res.json().catch(function() { return {}; });
    const msg = (err && err.error && err.error.message) ? err.error.message : 'HTTP ' + res.status;
    throw new Error(msg);
  }

  const data = await res.json();
  const text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
  if (!text) throw new Error('Empty response from Groq. Please try again.');
  return text;
}

// ── Progress Simulation ──────────────────────
function animateProgress(stages) {
  let i = 0;
  const fill = document.getElementById('progressFill');
  const msg  = document.getElementById('loadingMsg');

  function step() {
    if (i < stages.length) {
      msg.textContent  = stages[i].msg;
      fill.style.width = stages[i].pct + '%';
      i++;
      setTimeout(step, stages[i - 1].delay || 1200);
    }
  }
  step();
}

// ── Main Generate ────────────────────────────
async function generate() {
  hideError();

  const apiKey = document.getElementById('apiKey').value.trim();
  if (!apiKey) { showError('Please enter your Groq API key.'); return; }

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

  document.getElementById('results').classList.add('hidden');

  const loading = document.getElementById('loading');
  loading.classList.remove('hidden');
  document.getElementById('progressFill').style.width = '0%';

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
    const response = await callGroq(apiKey, prompt);
    const parsed   = parseResponse(response);

    renderKeywords(parsed.keywords || '');
    document.getElementById('cvOutput').textContent = parsed.cv || 'No CV output generated.';
    document.getElementById('clOutput').textContent = parsed.cl || 'No cover letter generated.';

    document.getElementById('progressFill').style.width = '100%';
    document.getElementById('loadingMsg').textContent   = 'Done!';

    setTimeout(function() {
      loading.classList.add('hidden');
      const results = document.getElementById('results');
      results.classList.remove('hidden');
      results.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 500);

  } catch (err) {
    loading.classList.add('hidden');
    showError('Groq API error: ' + err.message);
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
    const card = document.getElementById(elementId).closest('.card');
    const btn  = card.querySelector('.btn-sm:first-child');
    const orig = btn.textContent;
    btn.textContent = 'Copied!';
    btn.classList.add('copied');
    setTimeout(function() {
      btn.textContent = orig;
      btn.classList.remove('copied');
    }, 1800);
  } catch (e) {
    showError('Could not copy. Please select and copy manually.');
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

// ── Enter key shortcut ───────────────────────
document.getElementById('apiKey').addEventListener('keydown', function(e) {
  if (e.key === 'Enter') document.getElementById('jobDesc').focus();
});
