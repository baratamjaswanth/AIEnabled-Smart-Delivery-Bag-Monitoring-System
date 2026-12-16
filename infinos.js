// 
// STATE
// 
let bags = JSON.parse(localStorage.getItem('infinos_bags') || '[]');
let activeBagId = null;
let chartInstances = {};
let liveInterval = null;
let modalStep = 1;

const DEFAULT_CHANNEL_ID = '3297681';
const DEFAULT_API_KEY = 'C8DUVRKN6XZTK1A2';
const FEED_SCHEMA_VERSION = 2;
const BAG_CHANNELS = {
  
  "INF-0001": "3297681",
  "INF-0002": "3297681",
  "INF-0003": "3297681",
  "INF-0004": "3297681",
  "INF-0005": "3297681",
  "INF-0006": "3297681",
  "INF-0007": "3297681",
  "INF-0008": "3297681",
  "INF-0009": "3297681",
  "INF-0010": "3297681",

  "INF-0011": "3297681",
  "INF-0012": "3297681",
  "INF-0013": "3297681",
  "INF-0014": "3297681",
  "INF-0015": "3297681",
  "INF-0016": "3297681",
  "INF-0017": "3297681",
  "INF-0018": "3297681",
  "INF-0019": "3297681",
  "INF-0020": "3297681",

  "INF-0021": "3297681",
  "INF-0022": "3297681",
  "INF-0023": "3297681",
  "INF-0024": "3297681",
  "INF-0025": "3297681",
  "INF-0026": "3297681",
  "INF-0027": "3297681",
  "INF-0028": "3297681",
  "INF-0029": "3297681",
  "INF-0030": "3297681",

  "INF-0031": "3297681",
  "INF-0032": "3297681",
  "INF-0033": "3297681",
  "INF-0034": "3297681",
  "INF-0035": "3297681",
  "INF-0036": "3297681",
  "INF-0037": "3297681",
  "INF-0038": "3297681",
  "INF-0039": "3297681",
  "INF-0040": "3297681",

  "INF-0041": "3297681",
  "INF-0042": "3297681",
  "INF-0043": "3297681",
  "INF-0044": "3297681",
  "INF-0045": "3297681",
  "INF-0046": "3297681",
  "INF-0047": "3297681",
  "INF-0048": "3297681",
  "INF-0049": "3297681",
  "INF-0050": "3297681",

  "INF-0051": "3297681",
  "INF-0052": "3297681",
  "INF-0053": "3297681",
  "INF-0054": "3297681",
  "INF-0055": "3297681",
  "INF-0056": "3297681",
  "INF-0057": "3297681",
  "INF-0058": "3297681",
  "INF-0059": "3297681",
  "INF-0060": "3297681",

  "INF-0061": "3297681",
  "INF-0062": "3297681",
  "INF-0063": "3297681",
  "INF-0064": "3297681",
  "INF-0065": "3297681",
  "INF-0066": "3297681",
  "INF-0067": "3297681",
  "INF-0068": "3297681",
  "INF-0069": "3297681",
  "INF-0070": "3297681",

  "INF-0071": "3297681",
  "INF-0072": "3297681",
  "INF-0073": "3297681",
  "INF-0074": "3297681",
  "INF-0075": "3297681",
  "INF-0076": "3297681",
  "INF-0077": "3297681",
  "INF-0078": "3297681",
  "INF-0079": "3297681",
  "INF-0080": "3297681",

  "INF-0081": "3297681",
  "INF-0082": "3297681",
  "INF-0083": "3297681",
  "INF-0084": "3297681",
  "INF-0085": "3297681",
  "INF-0086": "3297681",
  "INF-0087": "3297681",
  "INF-0088": "3297681",
  "INF-0089": "3297681",
  "INF-0090": "3297681",

  "INF-0091": "3297681",
  "INF-0092": "3297681",
  "INF-0093": "3297681",
  "INF-0094": "3297681",
  "INF-0095": "3297681",
  "INF-0096": "3297681",
  "INF-0097": "3297681",
  "INF-0098": "3297681",
  "INF-0099": "3297681",
  "INF-0100": "3297681"
};

// 
// THINGSPEAK FETCH
// 
async function fetchThingSpeak(count = 20, channelId = DEFAULT_CHANNEL_ID, apiKey = '') {
  const safeChannelId = String(channelId || DEFAULT_CHANNEL_ID).trim();
  const safeApiKey = String(apiKey || '').trim();
  const params = new URLSearchParams({ results: String(count) });
  if (safeApiKey) params.set('api_key', safeApiKey);
  // Cache-buster to avoid stale CDN/browser responses during rapid testing.
  params.set('_ts', String(Date.now()));
  const url = `https://api.thingspeak.com/channels/${safeChannelId}/feeds.json?${params.toString()}`;
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`ThingSpeak error ${res.status}${body ? `: ${body}` : ''}`);
  }
  return res.json();
}

function parseFeeds(feeds) {
  const toNumberOrNull = (value) => {
    const n = parseFloat(value);
    return Number.isFinite(n) ? n : null;
  };

  const parsed = (Array.isArray(feeds) ? feeds : []).map(f => ({
    timestamp:   new Date(f.created_at),
    entryId:     Number(f.entry_id) || 0,
    // Current INFINOS mapping: field1 is hot, field3 is cold.
    hotTemp:     toNumberOrNull(f.field1),
    coldTemp:    toNumberOrNull(f.field3),
    humidity:    toNumberOrNull(f.field4),
  }));

  // Keep a stable oldest -> newest order so "latest" logic is always correct.
  parsed.sort((a, b) => {
    const ta = a.timestamp instanceof Date ? a.timestamp.getTime() : 0;
    const tb = b.timestamp instanceof Date ? b.timestamp.getTime() : 0;
    if (ta !== tb) return ta - tb;
    return (a.entryId || 0) - (b.entryId || 0);
  });

  return parsed;
}

// 
// BAGS CRUD
// 
function saveBags() {
  localStorage.setItem('infinos_bags', JSON.stringify(bags));
}

function deleteBag(e, bagId) {
  e.stopPropagation(); // don't trigger selectBag
  const bag = bags.find(b => b.id === bagId);
  if (!bag) return;
  if (!confirm(`Remove "${bag.name}" from your dashboard?`)) return;

  bags = bags.filter(b => b.id !== bagId);
  saveBags();

  // If deleted bag was active, clear monitor
  if (activeBagId === bagId) {
    activeBagId = null;
    if (liveInterval) { clearInterval(liveInterval); liveInterval = null; }
    document.getElementById('monitorContent').innerHTML = `
      <div class="empty-monitor">
        <div class="empty-icon"></div>
        <div class="empty-title">Select a bag to monitor</div>
        <div class="empty-desc">Tap any bag card above to view real-time temperature readings and history charts.</div>
      </div>`;
  }

  renderDevices();
}

function getLatestReading(bag) {
  const history = bag && Array.isArray(bag.history) ? bag.history : [];
  if (!history.length) return null;
  let latest = history[0];
  for (let i = 1; i < history.length; i += 1) {
    const cur = history[i];
    const lt = latest && latest.timestamp ? new Date(latest.timestamp).getTime() : 0;
    const ct = cur && cur.timestamp ? new Date(cur.timestamp).getTime() : 0;
    if (ct > lt) {
      latest = cur;
      continue;
    }
    if (ct === lt && (Number(cur.entryId) || 0) > (Number(latest.entryId) || 0)) {
      latest = cur;
    }
  }
  return latest;
}

function getLatestValueForKey(bag, key) {
  const history = bag && bag.history ? bag.history : [];
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const v = history[i] && history[i][key];
    if (v != null && !Number.isNaN(v)) return v;
  }
  return null;
}

function hasAnyTempData(bag, key) {
  const history = bag && bag.history ? bag.history : [];
  return history.some(h => h && h[key] != null && !Number.isNaN(h[key]));
}

function getBagTempCapabilities(bag) {
  const latest = getLatestReading(bag);
  return {
    hasHotData: Boolean(latest && latest.hotTemp != null && !Number.isNaN(latest.hotTemp)),
    hasColdData: Boolean(latest && latest.coldTemp != null && !Number.isNaN(latest.coldTemp)),
  };
}

// 
// RENDER DEVICES GRID
// 
function renderDevices() {
  const grid = document.getElementById('devicesGrid');
  const devicesPageGrid = document.getElementById('devicesPageGrid');
  updateStats();
  renderAnalytics();

  if (!bags.length) {
    const emptyHtml = `
      <div style="grid-column:1/-1;text-align:center;padding:48px 20px;color:var(--muted)">
        <div style="font-size:38px;margin-bottom:12px;opacity:.22"></div>
        <div style="font-family:'Syne',sans-serif;font-size:0.9rem;font-weight:700;margin-bottom:5px">No bags claimed yet</div>
        <div style="font-size:0.75rem">Tap <strong style="color:var(--orange)">+ Claim Bag</strong> to add your first delivery bag</div>
      </div>`;
    grid.innerHTML = emptyHtml;
    if (devicesPageGrid) devicesPageGrid.innerHTML = emptyHtml;
    return;
  }

  const cardsHtml = bags.map(bag => {
    const r = getLatestReading(bag);
    const latestHot = getLatestValueForKey(bag, 'hotTemp');
    const latestCold = getLatestValueForKey(bag, 'coldTemp');
    const isActive = bag.id === activeBagId;
    const { hasHotData, hasColdData } = getBagTempCapabilities(bag);
    const hotCardHtml = hasHotData ? `
        <div class="dread">
          <div class="dread-label"> Hot</div>
          <div class="dread-val" style="color:var(--hot)">${latestHot != null ? latestHot.toFixed(1) : '--'} deg C</div>
        </div>` : '';
    const coldCardHtml = hasColdData ? `
        <div class="dread">
          <div class="dread-label"> Cold</div>
          <div class="dread-val" style="color:var(--cold)">${latestCold != null ? latestCold.toFixed(1) : '--'} deg C</div>
        </div>` : '';

    return `<div class="device-card ${isActive ? 'active' : ''}"
        onclick="selectBag('${bag.id}')">
      <div class="dcard-top">
        <div class="dcard-icon"></div>
        <div class="dcard-status online">LIVE</div>
      </div>
      <div class="dcard-name">${bag.name}</div>
      <div class="dcard-code">${bag.code}</div>
      <div class="dcard-readings">
        ${hotCardHtml}
        ${coldCardHtml}
      </div>
      <div class="dcard-actions">
        <button class="btn-delete" onclick="deleteBag(event, '${bag.id}')">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/>
          </svg>
          Delete
        </button>
      </div>
    </div>`;
  }).join('');

  grid.innerHTML = cardsHtml;
  if (devicesPageGrid) devicesPageGrid.innerHTML = cardsHtml;
}

function updateStats() {
  const total = bags.length;
  document.getElementById('statTotal').textContent = total;
  document.getElementById('statOnline').textContent = total;

  if (total > 0) {
    const hotVals  = bags.map(b => { const r = getLatestReading(b); return r && r.hotTemp  != null ? r.hotTemp  : null; }).filter(v => v !== null);
    const coldVals = bags.map(b => { const r = getLatestReading(b); return r && r.coldTemp != null ? r.coldTemp : null; }).filter(v => v !== null);
    document.getElementById('statHot').textContent  = hotVals.length  ? (hotVals.reduce((a,b)=>a+b)  / hotVals.length).toFixed(1)  : '--';
    document.getElementById('statCold').textContent = coldVals.length ? (coldVals.reduce((a,b)=>a+b) / coldVals.length).toFixed(1) : '--';
  }
}

function renderAnalytics() {
  const allReadings = bags.flatMap(b => b.history || []);
  const hotVals = allReadings.map(r => r.hotTemp).filter(v => v != null && !Number.isNaN(v));
  const coldVals = allReadings.map(r => r.coldTemp).filter(v => v != null && !Number.isNaN(v));
  const uniqueChannels = new Set(bags.map(b => String(b.channelId || '')).filter(Boolean));

  const totalEl = document.getElementById('anaTotalReadings');
  const hotMaxEl = document.getElementById('anaHotMax');
  const coldMinEl = document.getElementById('anaColdMin');
  const channelsEl = document.getElementById('anaChannels');
  if (!totalEl || !hotMaxEl || !coldMinEl || !channelsEl) return;

  totalEl.textContent = String(allReadings.length);
  hotMaxEl.textContent = hotVals.length ? `${Math.max(...hotVals).toFixed(1)} deg C` : '--';
  coldMinEl.textContent = coldVals.length ? `${Math.min(...coldVals).toFixed(1)} deg C` : '--';
  channelsEl.textContent = String(uniqueChannels.size);
}

// 
// SELECT BAG & RENDER MONITOR
// 
function selectBag(id) {
  activeBagId = id;
  const bag = bags.find(b => b.id === id);
  if (!bag) return;

  renderDevices();
  renderMonitor(bag);
  // smooth scroll to monitor on mobile
  if (window.innerWidth <= 640) {
    setTimeout(() => {
      document.querySelector('.monitor-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  }

  if (liveInterval) clearInterval(liveInterval);
  liveInterval = setInterval(() => updateBagData(id), 15000);
}

function renderMonitor(bag) {
  const r = getLatestReading(bag);
  const latestHot = getLatestValueForKey(bag, 'hotTemp');
  const latestCold = getLatestValueForKey(bag, 'coldTemp');
  const history = bag.history || [];
  const { hasHotData, hasColdData } = getBagTempCapabilities(bag);

  const labels   = history.map(h => {
    const d = h.timestamp instanceof Date ? h.timestamp : new Date(h.timestamp);
    return d.toLocaleTimeString('en-US', { hour:'2-digit', minute:'2-digit' });
  });
  const hotData  = history.map(h => h.hotTemp  ?? null);
  const coldData = history.map(h => h.coldTemp ?? null);
  const now = new Date();

  const hotVal  = (latestHot != null) ? latestHot.toFixed(2) + ' deg C' : '--';
  const coldVal = (latestCold != null) ? latestCold.toFixed(2) + ' deg C' : '--';
  const hotLiveCardHtml = hasHotData ? `
        <div class="rb-card hot">
          <div class="rb-label"> Hot Zone Temp</div>
          <div class="rb-value" id="liveHot">${hotVal}</div>
          <div class="rb-sub">field1 - ThingSpeak</div>
        </div>` : '';
  const coldLiveCardHtml = hasColdData ? `
        <div class="rb-card cold">
          <div class="rb-label"> Cold Zone Temp</div>
          <div class="rb-value" id="liveCold">${coldVal}</div>
          <div class="rb-sub">field3 - ThingSpeak</div>
        </div>` : '';
  const hotChartHtml = hasHotData ? `
        <div class="chart-card">
          <div class="chart-title">
            <span class="chart-dot" style="background:var(--hot)"></span>
            Hot Zone History (deg C)
          </div>
          <div class="chart-wrapper"><canvas id="chartHot"></canvas></div>
        </div>` : '';
  const coldChartHtml = hasColdData ? `
        <div class="chart-card">
          <div class="chart-title">
            <span class="chart-dot" style="background:var(--cold)"></span>
            Cold Zone History (deg C)
          </div>
          <div class="chart-wrapper"><canvas id="chartCold"></canvas></div>
        </div>` : '';

  document.getElementById('monitorContent').innerHTML = `
    <div class="mp-header">
      <div>
        <div class="mp-title"> Live: ${bag.name}</div>
        <div class="mp-meta">Code: ${bag.code} - Channel ${bag.channelId || DEFAULT_CHANNEL_ID} - Auto-refresh every 15s</div>
      </div>
      <div class="mp-actions">
        <div class="live-badge">LIVE</div>
        <button class="btn-export" onclick="exportBagPdf()">Download PDF</button>
      </div>
    </div>
    <div class="mp-body">
      <div class="timestamp-bar">
         Updated: <strong>${now.toLocaleTimeString()}</strong>
        &nbsp;&nbsp; ${history.length} readings loaded
      </div>

      <div class="readings-row">
        ${hotLiveCardHtml}
        ${coldLiveCardHtml}
      </div>

      <div class="charts-grid">
        ${hotChartHtml}
        ${coldChartHtml}
      </div>
    </div>
  `;

  Object.keys(chartInstances).forEach(cid => {
    try { chartInstances[cid].destroy(); } catch(e) {}
    delete chartInstances[cid];
  });

  const baseOptions = (unit) => {
    const style = getComputedStyle(document.documentElement);
    const tickColor = style.getPropertyValue('--chart-tick').trim() || '#6b7080';
    const gridColor = style.getPropertyValue('--chart-grid').trim() || 'rgba(255,255,255,0.03)';
    const textColor = style.getPropertyValue('--text').trim() || '#F0F1F5';
    const mutedColor = style.getPropertyValue('--muted').trim() || '#6b7080';
    const surfaceColor = style.getPropertyValue('--surface2').trim() || '#14171f';
    return {
      responsive: true, maintainAspectRatio: false,
      animation: { duration: 500, easing: 'easeOutQuart' },
      plugins: { legend: { display: false }, tooltip: {
        backgroundColor: surfaceColor,
        borderColor: style.getPropertyValue('--border-strong').trim(),
        borderWidth: 1,
        titleColor: textColor, bodyColor: mutedColor, padding: 10,
        callbacks: { label: ctx => ` ${ctx.parsed.y != null ? ctx.parsed.y.toFixed(2) : ''} ${unit}` }
      }},
      scales: {
        x: { ticks: { color: tickColor, font:{size:9}, maxRotation:0, maxTicksLimit:5 }, grid: { color: gridColor }, border: { display:false } },
        y: { ticks: { color: tickColor, font:{size:9} }, grid: { color: gridColor }, border: { display:false } }
      }
    };
  };

  function gradient(ctx, rgb) {
    const g = ctx.createLinearGradient(0, 0, 0, 200);
    g.addColorStop(0, `rgba(${rgb},0.28)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    return g;
  }

  if (hasHotData) {
    const hotCtx = document.getElementById('chartHot').getContext('2d');
    chartInstances['chartHot'] = new Chart(hotCtx, {
      type:'line', data:{
        labels,
        datasets:[{ data:hotData, borderColor:'rgb(255,107,53)',
          backgroundColor:gradient(hotCtx,'255,107,53'),
          fill:true, tension:.4, pointRadius:2.5,
          pointBackgroundColor:'rgb(255,107,53)', borderWidth:1.8, spanGaps:true }]
      }, options: baseOptions('C')
    });
  }

  if (hasColdData) {
    const coldCtx = document.getElementById('chartCold').getContext('2d');
    chartInstances['chartCold'] = new Chart(coldCtx, {
      type:'line', data:{
        labels,
        datasets:[{ data:coldData, borderColor:'rgb(56,189,248)',
          backgroundColor:gradient(coldCtx,'56,189,248'),
          fill:true, tension:.4, pointRadius:2.5,
          pointBackgroundColor:'rgb(56,189,248)', borderWidth:1.8, spanGaps:true }]
      }, options: baseOptions('C')
    });
  }
}

function exportBagPdf() {
  const bag = bags.find(b => b.id === activeBagId);
  if (!bag || !bag.history || !bag.history.length) {
    alert('No readings available to export yet.');
    return;
  }

  if (!window.jspdf || !window.jspdf.jsPDF) {
    alert('PDF library failed to load. Please check your internet connection and try again.');
    return;
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();

  const history = bag.history;
  const title = 'Temperature Readings';
  const subtitle = `Bag: ${bag.name}  |  Code: ${bag.code || '-'}`;
  const generated = `Generated: ${new Date().toLocaleString()}`;

  let y = 15;
  doc.setFontSize(16);
  doc.text(title, 14, y);
  y += 7;

  doc.setFontSize(10);
  doc.text(subtitle, 14, y);
  y += 5;
  doc.text(generated, 14, y);
  y += 8;

  // table header
  doc.setFontSize(10);
  doc.setFont(undefined, 'bold');
  doc.text('#', 14, y);
  doc.text('Time', 24, y);
  doc.text('Hot (C)', 100, y);
  doc.text('Cold (C)', 140, y);
  doc.setFont(undefined, 'normal');
  y += 5;

  const lineHeight = 5;
  const bottomMargin = 280;

  history.forEach((h, idx) => {
    const d = h.timestamp instanceof Date ? h.timestamp : new Date(h.timestamp);
    const hot = h.hotTemp != null ? h.hotTemp.toFixed(2) : '';
    const cold = h.coldTemp != null ? h.coldTemp.toFixed(2) : '';

    if (y > bottomMargin) {
      doc.addPage();
      y = 20;
    }

    doc.text(String(idx + 1), 14, y);
    doc.text(d.toLocaleString(), 24, y);
    doc.text(String(hot), 100, y);
    doc.text(String(cold), 140, y);
    y += lineHeight;
  });

  const fileName = `infinos-readings-${bag.name.replace(/\s+/g, '_')}.pdf`;
  doc.save(fileName);
}

async function updateBagData(bagId) {
  try {
    const bag = bags.find(b => b.id === bagId);
    if (!bag) return;

    const data = await fetchThingSpeak(20, bag.channelId, bag.apiKey);
    const parsed = parseFeeds(data.feeds);
    bag.history = parsed;
    bag.feedSchemaVersion = FEED_SCHEMA_VERSION;
    bag.lastSeen = new Date().toISOString();
    saveBags();

    if (activeBagId === bagId) renderMonitor(bag);
    renderDevices();

    const r = parsed[parsed.length - 1];
    if (r) {
      const hotEl  = document.getElementById('liveHot');
      const coldEl = document.getElementById('liveCold');
      if (hotEl)  { hotEl.textContent  = r.hotTemp  != null ? r.hotTemp.toFixed(2)  + 'C' : ''; flash(hotEl); }
      if (coldEl) { coldEl.textContent = r.coldTemp != null ? r.coldTemp.toFixed(2) + 'C' : ''; flash(coldEl); }
    }
  } catch(e) { console.error('Update error:', e); }
}

function flash(el) {
  el.style.transition = 'opacity .1s';
  el.style.opacity = '0.4';
  setTimeout(() => { el.style.opacity = '1'; }, 200);
}

async function refreshAll() {
  const icon = document.getElementById('refreshIcon');
  if (icon) icon.style.animation = 'spin .55s linear infinite';

  for (const bag of bags) {
    try {
      const data = await fetchThingSpeak(20, bag.channelId, bag.apiKey);
      const parsed = parseFeeds(data.feeds);
      bag.history = parsed;
      bag.feedSchemaVersion = FEED_SCHEMA_VERSION;
      bag.lastSeen = new Date().toISOString();
    } catch(e) {}
  }
  saveBags(); renderDevices();
  if (activeBagId) { const bag = bags.find(b=>b.id===activeBagId); if(bag) renderMonitor(bag); }
  if (icon) setTimeout(() => { icon.style.animation = ''; }, 900);
}

// 
// CLAIM MODAL
// 
function openClaimModal() {
  modalStep = 1;
  document.getElementById('deviceCodeInput').value = '';
  document.getElementById('channelIdInput').value = '';
  document.getElementById('readApiKeyInput').value = '';
  document.getElementById('bagNameInput').value = '';
  document.getElementById('errorBox').className = 'error-msg';
  updateModalUI();
  document.getElementById('claimModal').classList.add('open');
  setTimeout(() => document.getElementById('deviceCodeInput').focus(), 320);
}
function closeClaimModal() {
  document.getElementById('claimModal').classList.remove('open');
}

function updateModalUI() {
  const s1 = document.getElementById('step1Content');
  const s2 = document.getElementById('step2Content');
  const d1 = document.getElementById('step1dot');
  const d2 = document.getElementById('step2dot');
  const line = document.getElementById('stepLine');
  const nextBtn = document.getElementById('nextBtn');
  const backBtn = document.getElementById('backBtn');

  if (modalStep === 1) {
    s1.style.display='block'; s2.style.display='none';
    d1.className='step-dot active'; d1.textContent='1';
    d2.className='step-dot';
    line.className='step-line';
    nextBtn.textContent='Continue ';
    backBtn.textContent='Cancel'; backBtn.onclick=closeClaimModal;
  } else {
    s1.style.display='none'; s2.style.display='block';
    d1.className='step-dot done'; d1.textContent='';
    d2.className='step-dot active';
    line.className='step-line done';
    nextBtn.textContent='Claim Bag ';
    backBtn.textContent=' Back'; backBtn.onclick=()=>{ modalStep=1; updateModalUI(); };
  }
}



async function modalNext() {
  const errorBox = document.getElementById('errorBox');
  errorBox.className = 'error-msg';
  const nextBtn = document.getElementById('nextBtn');

  if (modalStep === 1) {
    const code = document.getElementById('deviceCodeInput').value.trim().toUpperCase();
    if (!code) {
      errorBox.textContent = 'Please enter Device Code';
      errorBox.className = 'error-msg show';
      return;
    }
    document.getElementById('channelIdInput').value = '3297681';
    document.getElementById('verifyInfo').textContent = 'Channel 3297681 Ready';
    modalStep = 2;
    updateModalUI();
    return;
  } else {
    const name = document.getElementById('bagNameInput').value.trim();
    const code = document.getElementById('deviceCodeInput').value.trim().toUpperCase();
    const channelId = '3297681';

    if (!name) {
      errorBox.textContent = 'Please enter a bag name';
      errorBox.className = 'error-msg show';
      return;
    }

    const newBag = {
      id: 'bag_' + Date.now(),
      name,
      code,
      channelId,
      apiKey: '',
      history: [],
      feedSchemaVersion: FEED_SCHEMA_VERSION,
      claimedAt: new Date().toISOString(),
      lastSeen: new Date().toISOString()
    };

    bags.push(newBag);
    saveBags();
    closeClaimModal();
    renderDevices();
    selectBag(newBag.id);
  }
}


function modalBack() { closeClaimModal(); }

function handleOverlayClick(e) {
  if (e.target === document.getElementById('claimModal')) closeClaimModal();
}

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeClaimModal();
  if (e.key === 'Enter' && document.getElementById('claimModal').classList.contains('open')) modalNext();
});

// 
// NAV
// 
function showPage(page, el) {
  document.querySelectorAll('.app-page').forEach(section => section.classList.remove('active'));
  const activePage = document.getElementById(`page-${page}`);
  if (activePage) activePage.classList.add('active');

  document.querySelectorAll('.nav-link[data-page], .mob-nav-btn[data-page]').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-page') === page);
  });
}

// 
// THEME TOGGLE
// 
function initTheme() {
  const saved = localStorage.getItem('infinos_theme');
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  if (saved === 'light' || (!saved && !prefersDark)) {
    document.documentElement.classList.add('light');
  }
  updateThemeIcons();
}

function toggleTheme() {
  const isLight = document.documentElement.classList.toggle('light');
  localStorage.setItem('infinos_theme', isLight ? 'light' : 'dark');
  document.querySelector('meta[name="theme-color"]').content = isLight ? '#F4F5F7' : '#060709';
  updateThemeIcons();
  // Re-render charts with new colors
  if (activeBagId) {
    const bag = bags.find(b => b.id === activeBagId);
    if (bag) renderMonitor(bag);
  }
}

function updateThemeIcons() {
  const isLight = document.documentElement.classList.contains('light');
  // Mobile nav emoji spans
  document.querySelectorAll('.mob-theme-moon').forEach(el => el.style.display = isLight ? 'none'  : 'block');
  document.querySelectorAll('.mob-theme-sun').forEach(el  => el.style.display = isLight ? 'block' : 'none');
}
async function init() {
  initTheme();
  // Migrate old bags with wrong field names (temperature  hotTemp/coldTemp)
  let migrated = false;
  bags.forEach(bag => {
    if (!bag.channelId) {
      bag.channelId = DEFAULT_CHANNEL_ID;
      migrated = true;
    }
    if (typeof bag.apiKey !== 'string') {
      bag.apiKey = bag.channelId === DEFAULT_CHANNEL_ID ? DEFAULT_API_KEY : '';
      migrated = true;
    }
    if (bag.history && bag.history.length > 0) {
      const sample = bag.history[0];
      let migratedLegacyShape = false;
      if ('temperature' in sample && !('hotTemp' in sample)) {
        bag.history = bag.history.map(h => ({
          timestamp: new Date(h.timestamp),
          hotTemp:  h.temperature ?? null,
          coldTemp: null,
          humidity: h.humidity   ?? null,
        }));
        bag.feedSchemaVersion = FEED_SCHEMA_VERSION;
        migratedLegacyShape = true;
        migrated = true;
      } else if ('hotHumidity' in sample) {
        // very old schema
        bag.history = bag.history.map(h => ({
          timestamp: new Date(h.timestamp),
          hotTemp:  h.hotTemp  ?? null,
          coldTemp: h.coldTemp ?? null,
          humidity: h.hotHumidity ?? null,
        }));
        bag.feedSchemaVersion = FEED_SCHEMA_VERSION;
        migratedLegacyShape = true;
        migrated = true;
      }
      if (!migratedLegacyShape && bag.feedSchemaVersion !== FEED_SCHEMA_VERSION) {
        bag.history = bag.history.map(h => ({
          ...h,
          hotTemp: h.coldTemp ?? null,
          coldTemp: h.hotTemp ?? null,
        }));
        bag.feedSchemaVersion = FEED_SCHEMA_VERSION;
        migrated = true;
      }
    }
  });
  if (migrated) saveBags();

  renderDevices();
  if (bags.length > 0) {
    for (const bag of bags) {
      try {
        const data = await fetchThingSpeak(20, bag.channelId, bag.apiKey);
        bag.history = parseFeeds(data.feeds);
        bag.feedSchemaVersion = FEED_SCHEMA_VERSION;
      } catch(e) {}
    }
    saveBags(); renderDevices(); selectBag(bags[0].id);
  }
}

init();

function autoFillChannel() {
    document.getElementById('channelIdInput').value = '3297681';
}