/* ═══════════════════════════════════════════
   GlowUp AI — Application Logic
   ═══════════════════════════════════════════ */

// ─── State Machine ───
let currentSection = 'hero';
let selectedFile = null;

const sections = ['hero', 'upload-section', 'analyzing-section', 'results-section', 'error-section'];

function showSection(id) {
  sections.forEach(s => {
    const el = document.getElementById(s);
    el.classList.remove('section--active');
  });
  // Small delay for transition effect
  setTimeout(() => {
    const target = document.getElementById(id);
    target.classList.add('section--active');
    currentSection = id;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, 50);
}

// ─── Navigation Bindings ───
document.getElementById('start-btn').addEventListener('click', () => showSection('upload-section'));
document.getElementById('back-to-hero').addEventListener('click', () => showSection('hero'));
document.getElementById('retry-btn').addEventListener('click', resetToUpload);
document.getElementById('error-retry-btn').addEventListener('click', resetToUpload);
document.getElementById('change-photo-btn').addEventListener('click', resetUpload);

function resetToUpload() {
  resetUpload();
  showSection('upload-section');
}

function resetUpload() {
  selectedFile = null;
  document.getElementById('file-input').value = '';
  document.getElementById('upload-methods').style.display = '';
  document.getElementById('preview-container').style.display = 'none';
  document.getElementById('camera-container').style.display = 'none';
  stopCamera();
}

// ─── Webcam Logic ───
let videoStream = null;
const videoEl = document.getElementById('camera-video');
const canvasEl = document.getElementById('camera-canvas');

document.getElementById('open-camera-btn').addEventListener('click', async () => {
  try {
    videoStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
    videoEl.srcObject = videoStream;
    document.getElementById('upload-methods').style.display = 'none';
    document.getElementById('camera-container').style.display = '';
  } catch (err) {
    alert('Camera access denied or not available.');
  }
});

document.getElementById('close-camera-btn').addEventListener('click', () => {
  resetUpload();
});

document.getElementById('capture-btn').addEventListener('click', () => {
  if (!videoStream) return;
  canvasEl.width = videoEl.videoWidth;
  canvasEl.height = videoEl.videoHeight;
  const ctx = canvasEl.getContext('2d');
  ctx.drawImage(videoEl, 0, 0, canvasEl.width, canvasEl.height);
  
  canvasEl.toBlob((blob) => {
    const file = new File([blob], "capture.jpg", { type: "image/jpeg" });
    stopCamera();
    handleFile(file);
  }, 'image/jpeg', 0.9);
});

function stopCamera() {
  if (videoStream) {
    videoStream.getTracks().forEach(track => track.stop());
    videoStream = null;
  }
}

// ─── Drag & Drop + File Input ───
const dropZone = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');

dropZone.addEventListener('click', () => fileInput.click());

dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('dropzone--dragover');
});
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dropzone--dragover'));
dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('dropzone--dragover');
  if (e.dataTransfer.files.length) handleFile(e.dataTransfer.files[0]);
});

fileInput.addEventListener('change', (e) => {
  if (e.target.files.length) handleFile(e.target.files[0]);
});

function handleFile(file) {
  if (!file.type.startsWith('image/')) {
    alert('Please select an image file (JPG, PNG, or WebP).');
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    alert('Image must be under 10MB.');
    return;
  }
  selectedFile = file;
  const reader = new FileReader();
  reader.onload = (e) => {
    const imgEl = document.getElementById('preview-img');
    imgEl.onload = () => runQualityChecks(imgEl);
    imgEl.src = e.target.result;
    document.getElementById('upload-methods').style.display = 'none';
    document.getElementById('camera-container').style.display = 'none';
    document.getElementById('preview-container').style.display = '';
  };
  reader.readAsDataURL(file);
}

function runQualityChecks(imgEl) {
  const qChecks = document.getElementById('quality-checks');
  qChecks.style.display = 'block';
  
  const sizeEl = document.getElementById('check-size');
  const lightEl = document.getElementById('check-light');
  const analyzeBtn = document.getElementById('analyze-btn');
  
  let sizeOk = false;
  let lightOk = false;

  // 1. Check Resolution
  if (imgEl.naturalWidth >= 480 && imgEl.naturalHeight >= 480) {
    sizeEl.className = 'quality-check-item pass';
    sizeEl.innerHTML = '<span class="quality-check-icon">✅</span> Good resolution (' + imgEl.naturalWidth + 'x' + imgEl.naturalHeight + ')';
    sizeOk = true;
  } else {
    sizeEl.className = 'quality-check-item fail';
    sizeEl.innerHTML = '<span class="quality-check-icon">❌</span> Low resolution (Min 480px required)';
  }

  // 2. Check Brightness (via Canvas)
  const canvas = document.createElement('canvas');
  canvas.width = imgEl.naturalWidth;
  canvas.height = imgEl.naturalHeight;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(imgEl, 0, 0);
  
  try {
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imgData.data;
    let r,g,b, avg;
    let colorSum = 0;
    
    // Sample every 10th pixel for performance
    for(let x = 0, len = data.length; x < len; x+=40) {
      r = data[x]; g = data[x+1]; b = data[x+2];
      avg = Math.floor((r+g+b)/3);
      colorSum += avg;
    }
    
    const brightness = Math.floor(colorSum / (imgEl.naturalWidth*imgEl.naturalHeight / 10));
    
    if (brightness < 40) {
      lightEl.className = 'quality-check-item fail';
      lightEl.innerHTML = '<span class="quality-check-icon">❌</span> Too dark. Please use better lighting.';
    } else if (brightness > 240) {
      lightEl.className = 'quality-check-item warn';
      lightEl.innerHTML = '<span class="quality-check-icon">⚠️</span> Too bright/washed out.';
      lightOk = true; // Still allow
    } else {
      lightEl.className = 'quality-check-item pass';
      lightEl.innerHTML = '<span class="quality-check-icon">✅</span> Good lighting detected';
      lightOk = true;
    }
  } catch(e) {
    // Canvas tainted (e.g. CORS), skip brightness check
    lightEl.className = 'quality-check-item pass';
    lightEl.innerHTML = '<span class="quality-check-icon">✅</span> Lighting check skipped';
    lightOk = true;
  }

  // Only enable analyze button if core checks pass
  analyzeBtn.disabled = !(sizeOk && lightOk);
  analyzeBtn.style.opacity = (sizeOk && lightOk) ? '1' : '0.5';
}

// ─── Analysis ───
document.getElementById('analyze-btn').addEventListener('click', startAnalysis);

const SKIN_FACTS = [
  "💡 Your skin is your body's largest organ.",
  "🧬 Skin renews itself approximately every 27 days.",
  "💧 Drinking water helps maintain skin elasticity.",
  "🌙 Most skin repair happens while you sleep.",
  "☀️ UV damage is the #1 cause of premature skin aging.",
  "🥑 Healthy fats in your diet support skin barrier function.",
  "🔬 Your skin has over 1,000 species of bacteria on it.",
];

async function startAnalysis() {
  if (!selectedFile) return;

  // Switch to analyzing view
  document.getElementById('scan-img').src = document.getElementById('preview-img').src;
  showSection('analyzing-section');

  const progressBar = document.getElementById('analysis-progress');
  const statusEl = document.getElementById('analysis-status');
  const factsEl = document.getElementById('analysis-facts');

  // Animate progress and rotate facts
  let progress = 0;
  let factIdx = 0;
  factsEl.innerHTML = `<p>${SKIN_FACTS[0]}</p>`;
  
  const progressTimer = setInterval(() => {
    progress = Math.min(progress + Math.random() * 3, 90);
    progressBar.style.width = progress + '%';
  }, 500);

  const factTimer = setInterval(() => {
    factIdx = (factIdx + 1) % SKIN_FACTS.length;
    factsEl.innerHTML = `<p>${SKIN_FACTS[factIdx]}</p>`;
  }, 3500);

  const statusMessages = [
    'Uploading image...', 'Detecting face...', 'Mapping skin regions...',
    'Analyzing texture & pores...', 'Checking for concerns...', 'Generating report...'
  ];
  let msgIdx = 0;
  const msgTimer = setInterval(() => {
    msgIdx = Math.min(msgIdx + 1, statusMessages.length - 1);
    statusEl.textContent = statusMessages[msgIdx];
    
    // Show skeletons after initial upload phases to build anticipation
    if (msgIdx === 2) {
      document.getElementById('analysis-skeletons').style.display = 'block';
    }
  }, 4000);

  try {
    const formData = new FormData();
    formData.append('image', selectedFile);

    statusEl.textContent = statusMessages[0];
    document.getElementById('analysis-skeletons').style.display = 'none';

    const response = await fetch('/api/analyze', { method: 'POST', body: formData });
    const data = await response.json();

    clearInterval(progressTimer);
    clearInterval(factTimer);
    clearInterval(msgTimer);

    if (!response.ok || !data.success) {
      // Show error with tips if provided
      showError(data.error || data.message || 'Analysis failed', data.photoTips);
      return;
    }

    progressBar.style.width = '100%';
    statusEl.textContent = 'Analysis complete!';
    await sleep(600);

    displayResults(data);
  } catch (err) {
    clearInterval(progressTimer);
    clearInterval(factTimer);
    clearInterval(msgTimer);
    console.error('Analysis error:', err);
    showError(err.message || 'An unexpected error occurred.');
  }
}

function showError(message, tips = null) {
  document.getElementById('error-message').textContent = message;

  // Render photo tips if provided
  const tipsContainer = document.getElementById('error-tips');
  if (tips && tips.length > 0) {
    tipsContainer.innerHTML = `
      <div class="error-tips">
        <p class="error-tips__title">📋 How to fix it:</p>
        <ul class="error-tips__list">
          ${tips.map(t => `<li>${t}</li>`).join('')}
        </ul>
      </div>
    `;
    tipsContainer.style.display = '';
  } else {
    tipsContainer.style.display = 'none';
  }

  showSection('error-section');
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

// ─── Results Display ───
// Keys map to normalized (hd_ prefix stripped) concern names
const CONCERN_META = {
  wrinkle:              { icon: '🔍', label: 'Wrinkles',             tip: 'Use retinol at night to boost collagen production.', isPositive: false },
  age_spot:             { icon: '⭕', label: 'Age Spots',             tip: 'Vitamin C serum can help fade hyperpigmentation.', isPositive: false },
  acne:                 { icon: '🔴', label: 'Acne',                  tip: 'Salicylic acid helps unclog pores and reduce breakouts.', isPositive: false },
  pore:                 { icon: '🔵', label: 'Pores',                 tip: 'Niacinamide helps minimize the appearance of pores.', isPositive: false },
  dark_circle:          { icon: '🌑', label: 'Dark Circles',          tip: 'Caffeine-infused eye cream can reduce puffiness.', isPositive: false },
  texture:              { icon: '✋', label: 'Texture',               tip: 'AHA/BHA exfoliants smooth rough skin texture.', isPositive: false },
  oiliness:             { icon: '💧', label: 'Oiliness',              tip: 'A lightweight, oil-free moisturizer keeps shine in check.', isPositive: false },
  redness:              { icon: '🌡️', label: 'Redness',              tip: 'Centella asiatica (cica) soothes irritated skin.', isPositive: false },
  firmness:             { icon: '💪', label: 'Firmness',              tip: 'Peptides help maintain skin firmness and elasticity.', isPositive: true },
  moisture:             { icon: '💦', label: 'Moisture',              tip: 'Hyaluronic acid draws moisture into the skin.', isPositive: true },
  radiance:             { icon: '✨', label: 'Radiance',              tip: 'Vitamin C and exfoliation boost skin radiance.', isPositive: true },
  eye_bag:              { icon: '👁️', label: 'Eye Bags',             tip: 'Cold compresses and peptide eye creams help reduce bags.', isPositive: false },
  droopy_upper_eyelid:  { icon: '🤨', label: 'Upper Eyelid Droop',    tip: 'Firming serums with DMAE can provide a lifting effect.', isPositive: false },
  droopy_lower_eyelid:  { icon: '👀', label: 'Lower Eyelid Droop',    tip: 'Peptide eye creams help improve eyelid firmness.', isPositive: false },
};

function displayResults(data) {
  // Server sends: { success, concerns, skinAge, overallScore, maskUrls }
  const concerns    = data.concerns    || {};
  const skinAge     = data.skinAge     || null;
  const overallScore = data.overallScore ?? 75;
  const maskUrls     = data.maskUrls || {};
  const regions      = data.regions || {};

  console.log('Rendering results:', { concerns, skinAge, overallScore });

  // ── Setup Visual Box (Heatmap / Simulation) ──
  setupVisuals(maskUrls);

  // ── Render Overall Score Ring ──
  const scoreRingSvg = document.querySelector('.score-ring__svg');
  if (!document.getElementById('scoreGradient')) {
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    defs.innerHTML = `
      <linearGradient id="scoreGradient" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#7C3AED"/>
        <stop offset="100%" stop-color="#EC4899"/>
      </linearGradient>`;
    scoreRingSvg.prepend(defs);
  }

  const circle = document.getElementById('score-circle');
  const circumference = 2 * Math.PI * 52;
  circle.style.strokeDasharray = circumference;
  circle.style.strokeDashoffset = circumference;

  // ── Render Meta Badges ──
  const metaEl = document.getElementById('results-meta');
  metaEl.innerHTML = '';
  const count = Object.keys(concerns).length;
  metaEl.innerHTML += `<span class="meta-badge">📊 ${count} Metrics Analyzed</span>`;

  // ── Render Concern Cards ──
  const grid = document.getElementById('concerns-grid');
  grid.innerHTML = '';

  const sortedConcerns = Object.entries(concerns)
    .filter(([, v]) => typeof v === 'number')
    .sort((a, b) => a[1] - b[1]); // worst first

  sortedConcerns.forEach(([key, score], i) => {
    const meta = CONCERN_META[key] || { icon: '📊', label: formatLabel(key), tip: '', isPositive: false };
    
    let displayValue, sevLabel, sevCls, barColor;
    if (meta.isPositive) {
      displayValue = score;
      if (score >= 70) { sevLabel = 'Excellent'; sevCls = 'severity--good'; barColor = 'var(--success)'; }
      else if (score >= 40) { sevLabel = 'Moderate'; sevCls = 'severity--moderate'; barColor = 'var(--warning)'; }
      else { sevLabel = 'Low'; sevCls = 'severity--concern'; barColor = 'var(--danger)'; }
    } else {
      displayValue = 100 - score;
      if (displayValue <= 30) { sevLabel = 'Minimal'; sevCls = 'severity--good'; barColor = 'var(--success)'; }
      else if (displayValue <= 60) { sevLabel = 'Moderate'; sevCls = 'severity--moderate'; barColor = 'var(--warning)'; }
      else { sevLabel = 'Severe'; sevCls = 'severity--concern'; barColor = 'var(--danger)'; }
    }

    const displayScore = Number.isInteger(displayValue) ? displayValue : Number(displayValue.toFixed(1));
    const card = document.createElement('div');
    card.className = 'concern-card';
    card.style.animationDelay = `${i * 0.08}s`;
    
    // Add hover event for heatmap
    if (maskUrls[key]) {
      card.addEventListener('mouseenter', () => showHeatmapMask(key));
      card.addEventListener('mouseleave', () => hideHeatmapMask(key));
      card.style.cursor = 'pointer';
    }

    // Region Breakdown HTML
    let regionsHtml = '';
    if (regions[key]) {
      const regionEntries = Object.entries(regions[key]);
      if (regionEntries.length > 0) {
        regionsHtml = `<div class="concern-card__regions">`;
        regionEntries.forEach(([rName, rScore]) => {
          let rDisplayVal = meta.isPositive ? rScore : 100 - rScore;
          const rDisplayScore = Number.isInteger(rDisplayVal) ? rDisplayVal : Number(rDisplayVal.toFixed(1));
          regionsHtml += `<div class="region-row"><span class="region-name">${rName}</span><span class="region-score">${rDisplayScore}/100</span></div>`;
        });
        regionsHtml += `</div>`;
      }
    }

    card.innerHTML = `
      <div class="concern-card__header">
        <span class="concern-card__name"><span class="concern-card__icon">${meta.icon}</span> ${meta.label}</span>
        <span class="concern-card__severity ${sevCls}">${sevLabel}</span>
      </div>
      <div class="concern-card__bar"><div class="concern-card__bar-fill" data-width="${displayValue}" style="background:${barColor}"></div></div>
      <span class="concern-card__score">${displayScore}<span class="concern-card__max"> / 100</span></span>
      ${regionsHtml}
      ${meta.tip ? `<p class="concern-card__tip">${meta.tip}</p>` : ''}
    `;
    grid.appendChild(card);
  });

  // ── Render Persona Badge ──
  renderPersonaBadge(overallScore, concerns);

  // ── Render Recommendations ──
  renderRecommendations(concerns);

  // ── Show results and animate ──
  showSection('results-section');

  setTimeout(() => {
      const offset = circumference - (overallScore / 100) * circumference;
      circle.style.strokeDashoffset = offset;
      animateCounter(document.getElementById('score-value'), 0, overallScore, 1200);
      document.querySelectorAll('.concern-card__bar-fill').forEach(bar => {
        bar.style.width = bar.dataset.width + '%';
      });
    }, 200);
  }

  function formatLabel(key) {
    return key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  }

  function animateCounter(el, start, end, duration) {
    const range = end - start;
    const startTime = performance.now();
    function tick(now) {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3); // easeOutCubic
      el.textContent = Math.round(start + range * eased);
      if (progress < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  // ─── PDF Export ───
  document.getElementById('download-pdf-btn').addEventListener('click', () => {
    const element = document.getElementById('results-section');
    element.classList.add('pdf-mode');
    
    const opt = {
      margin:       [10, 10, 10, 10],
      filename:     'GlowUp_AI_Skin_Report.pdf',
      image:        { type: 'jpeg', quality: 0.98 },
      html2canvas:  { scale: 2, useCORS: true, scrollY: 0, scrollX: 0 },
      jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' }
    };

    // Temporarily hide buttons for the PDF
    const actions = document.querySelector('.results__actions');
    actions.style.display = 'none';

    html2pdf().set(opt).from(element).save().then(() => {
      // Restore buttons and remove class
      element.classList.remove('pdf-mode');
      actions.style.display = 'flex';
    });
  });

// ─── Visuals (Heatmap & Slider) ───
function setupVisuals(maskUrls) {
  const imgSrc = document.getElementById('preview-img').src;
  
  // Set base images
  document.getElementById('results-base-img').src = imgSrc;
  document.getElementById('ba-before').src = imgSrc;
  document.getElementById('ba-after').src = imgSrc; // Mock uses CSS filter

  // Clear old masks
  const container = document.getElementById('heatmap-container');
  container.querySelectorAll('.heatmap-mask').forEach(el => el.remove());

  // Inject masks
  for (const [key, url] of Object.entries(maskUrls)) {
    const img = document.createElement('img');
    img.className = 'heatmap-mask';
    img.id = `mask-${key}`;
    img.src = url;
    // Set color blend based on concern for realism
    if (['redness', 'acne'].includes(key)) img.style.filter = 'hue-rotate(320deg) saturate(2)';
    else if (['pore', 'texture'].includes(key)) img.style.filter = 'hue-rotate(200deg)';
    container.appendChild(img);
  }

  // Setup tabs
  document.querySelectorAll('.visual-tab').forEach(btn => {
    btn.onclick = () => {
      document.querySelectorAll('.visual-tab').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.visual-view').forEach(v => v.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`view-${btn.dataset.tab}`).classList.add('active');
    };
  });

  // Setup slider
  const slider = document.getElementById('ba-slider');
  const wrapper = document.getElementById('ba-after-wrapper');
  const handle = document.getElementById('ba-handle');
  
  let isDragging = false;
  
  function onMove(e) {
    if (!isDragging) return;
    const rect = slider.getBoundingClientRect();
    let x = (e.touches ? e.touches[0].clientX : e.clientX) - rect.left;
    x = Math.max(0, Math.min(x, rect.width));
    const percent = (x / rect.width) * 100;
    wrapper.style.width = `${percent}%`;
    handle.style.left = `${percent}%`;
  }
  
  slider.addEventListener('mousedown', () => isDragging = true);
  slider.addEventListener('touchstart', () => isDragging = true);
  window.addEventListener('mouseup', () => isDragging = false);
  window.addEventListener('touchend', () => isDragging = false);
  window.addEventListener('mousemove', onMove);
  window.addEventListener('touchmove', onMove);
}

function showHeatmapMask(key) {
  const mask = document.getElementById(`mask-${key}`);
  if (mask) mask.classList.add('active');
}

function hideHeatmapMask(key) {
  const mask = document.getElementById(`mask-${key}`);
  if (mask) mask.classList.remove('active');
}

// ─── Persona Badge ───
const PERSONAS = [
  { name: 'The Flawless Canvas', emoji: '✨', threshold: 85, desc: 'Your skin is exceptionally clear and balanced. Keep up the great work maintaining that natural barrier!' },
  { name: 'The Resilient Glow', emoji: '🛡️', threshold: 75, desc: 'Your skin shows great resilience. Focus on targeted treatments for minor concerns to unlock your ultimate glow.' },
  { name: 'The Seeking Balance', emoji: '⚖️', threshold: 50, desc: 'Your skin is looking for a little extra TLC. A consistent routine focusing on hydration will work wonders.' },
  { name: 'The Renewal Journey', emoji: '🌱', threshold: 0, desc: 'Your skin is ready for a fresh start. Gentle, restorative care will help rebuild your skin barrier.' }
];

function renderPersonaBadge(score, concerns) {
  const container = document.getElementById('persona-container');
  const persona = PERSONAS.find(p => score >= p.threshold) || PERSONAS[PERSONAS.length - 1];
  
  // Find top concern (the one with the lowest health score)
  const topConcern = Object.entries(concerns)
    .sort((a, b) => a[1] - b[1])[0];
    
  let concernText = '';
  if (topConcern && topConcern[1] < 70) {
    const label = (CONCERN_META[topConcern[0]]?.label || topConcern[0]).toLowerCase();
    concernText = `<p style="font-size:0.8rem; margin-top:12px; color:var(--text-muted);">Primary focus: ${label}</p>`;
  }

  container.innerHTML = `
    <div class="persona-card">
      <div class="persona-emoji">${persona.emoji}</div>
      <div class="persona-name">${persona.name}</div>
      <div class="persona-desc">${persona.desc}</div>
      ${concernText}
    </div>
  `;
}

// ─── Recommendation Engine ───
// Keys match normalized (hd_ stripped) concern names from API
const INGREDIENT_DB = {
  wrinkle:      [{ name: 'Retinol',          icon: '🧪' }, { name: 'Peptides',          icon: '🔬' }, { name: 'Vitamin C',   icon: '🍊' }],
  age_spot:     [{ name: 'Vitamin C',         icon: '🍊' }, { name: 'Niacinamide',       icon: '💊' }, { name: 'Arbutin',     icon: '🌿' }],
  acne:         [{ name: 'Salicylic Acid',    icon: '🧴' }, { name: 'Niacinamide',       icon: '💊' }, { name: 'Tea Tree Oil',icon: '🌿' }],
  pore:         [{ name: 'Niacinamide',       icon: '💊' }, { name: 'BHA',               icon: '🧴' }, { name: 'Clay',        icon: '🏺' }],
  dark_circle:  [{ name: 'Caffeine',          icon: '☕' }, { name: 'Vitamin K',         icon: '💚' }, { name: 'Peptides',    icon: '🔬' }],
  texture:      [{ name: 'AHA/Glycolic Acid', icon: '🧪' }, { name: 'Retinol',           icon: '🔬' }],
  oiliness:     [{ name: 'Niacinamide',       icon: '💊' }, { name: 'Zinc',              icon: '⚙️' }, { name: 'BHA',         icon: '🧴' }],
  redness:      [{ name: 'Centella Asiatica',  icon: '🌱' }, { name: 'Allantoin',         icon: '💧' }],
  firmness:     [{ name: 'Peptides',          icon: '🔬' }, { name: 'Retinol',           icon: '🧪' }, { name: 'DMAE',        icon: '⚡' }],
  moisture:     [{ name: 'Hyaluronic Acid',   icon: '💧' }, { name: 'Ceramides',         icon: '🛡️' }, { name: 'Squalane',    icon: '🫧' }],
  radiance:     [{ name: 'Vitamin C',         icon: '🍊' }, { name: 'AHA',               icon: '🧪' }, { name: 'Niacinamide', icon: '💊' }],
  eye_bag:      [{ name: 'Caffeine',          icon: '☕' }, { name: 'Peptides',          icon: '🔬' }, { name: 'Retinol',     icon: '🧪' }],
};

function renderRecommendations(concerns) {
  const topConcerns = Object.entries(concerns)
    .filter(([, v]) => typeof v === 'number')
    .sort((a, b) => a[1] - b[1])
    .slice(0, 4)
    .map(([k]) => k);

  // AM Routine
  const amSteps = [
    { product: 'Gentle Cleanser', detail: 'Removes overnight buildup without stripping moisture' },
    { product: 'Toner / Essence', detail: 'Balances pH and preps skin for actives' },
  ];
  if (topConcerns.some(c => ['age_spot', 'radiance', 'texture'].includes(c))) {
    amSteps.push({ product: 'Vitamin C Serum', detail: 'Brightens and protects against environmental damage' });
  } else {
    amSteps.push({ product: 'Hydrating Serum', detail: 'Niacinamide or hyaluronic acid for balanced hydration' });
  }
  amSteps.push(
    { product: 'Moisturizer', detail: topConcerns.includes('oiliness') ? 'Lightweight, oil-free gel moisturizer' : 'Rich cream with ceramides for barrier support' },
    { product: 'SPF 30+ Sunscreen', detail: 'Essential daily protection against UV damage and aging' }
  );

  // PM Routine
  const pmSteps = [
    { product: 'Double Cleanse', detail: 'Oil cleanser then water-based cleanser to remove all impurities' },
  ];
  if (topConcerns.some(c => ['acne', 'pore', 'oiliness'].includes(c))) {
    pmSteps.push({ product: 'BHA Exfoliant (2-3x/week)', detail: 'Salicylic acid unclogs pores and controls oil' });
  }
  if (topConcerns.some(c => ['wrinkle', 'firmness', 'texture'].includes(c))) {
    pmSteps.push({ product: 'Retinol Treatment', detail: 'Start low (0.25%) and gradually increase for anti-aging' });
  } else {
    pmSteps.push({ product: 'Treatment Serum', detail: 'Targeted serum based on your primary concerns' });
  }
  pmSteps.push(
    { product: 'Eye Cream', detail: topConcerns.includes('dark_circle') ? 'Caffeine + peptide formula for dark circles' : 'Hydrating eye cream with peptides' },
    { product: 'Night Moisturizer', detail: 'Rich, repairing cream to support overnight skin renewal' }
  );

  const routinesContainer = document.getElementById('routines-container');
  routinesContainer.innerHTML = `
    <div class="routine-card">
      <div class="routine-card__title">☀️ Morning Routine</div>
      ${amSteps.map((s, i) => `
        <div class="routine-step">
          <div class="routine-step__num">${i + 1}</div>
          <div class="routine-step__text">
            <span class="routine-step__product">${s.product}</span>
            <span class="routine-step__detail">${s.detail}</span>
          </div>
        </div>
      `).join('')}
    </div>
    <div class="routine-card">
      <div class="routine-card__title">🌙 Evening Routine</div>
      ${pmSteps.map((s, i) => `
        <div class="routine-step">
          <div class="routine-step__num">${i + 1}</div>
          <div class="routine-step__text">
            <span class="routine-step__product">${s.product}</span>
            <span class="routine-step__detail">${s.detail}</span>
          </div>
        </div>
      `).join('')}
    </div>
  `;

  // Ingredients
  const ingredientSet = new Map();
  topConcerns.forEach(c => {
    (INGREDIENT_DB[c] || []).forEach(ing => {
      if (!ingredientSet.has(ing.name)) ingredientSet.set(ing.name, ing);
    });
  });

  const ingredientsContainer = document.getElementById('ingredients-container');
  ingredientsContainer.innerHTML = '';
  ingredientSet.forEach(ing => {
    ingredientsContainer.innerHTML += `
      <span class="ingredient-tag">
        <span class="ingredient-tag__icon">${ing.icon}</span> ${ing.name}
      </span>`;
  });
}
