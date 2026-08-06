/* AuroraDrive frontend — intentionally no framework so learners can inspect every request. */

const appRoot = document.getElementById('app');
const headerRoot = document.getElementById('siteHeader');
const toastRoot = document.getElementById('toastRegion');

const state = {
  account: null,
  accountView: 'overview',
  challenges: [],
  solved: [],
  mode: 'guided'
};

const routeLabels = {
  '/': 'Discover',
  '/vehicles': 'Vehicles',
  '/charging': 'Charging',
  '/account': 'Owner portal',
  '/support': 'Support',
  '/recon': 'Recon',
  '/academy': 'Academy',
  '/ctf': 'CTF'
};

function escapeHtml(value = '') {
  return String(value).replace(/[&<>'"]/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#039;', '"': '&quot;'
  }[character]));
}

function money(value) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(Number(value || 0));
}

function currentPath() {
  return window.location.pathname === '/index.html' ? '/' : window.location.pathname;
}

function toast(message, type = 'info') {
  const node = document.createElement('div');
  node.className = `toast ${type === 'error' ? 'error' : ''}`;
  node.textContent = message;
  toastRoot.appendChild(node);
  window.setTimeout(() => node.remove(), 4300);
}

async function api(url, options = {}) {
  const settings = {
    headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers || {}) },
    ...options
  };
  const response = await fetch(url, settings);
  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : await response.text();
  if (!response.ok) {
    const message = typeof data === 'object' ? data.error || data.message : data;
    throw new Error(message || `Request failed (${response.status})`);
  }
  return { data, response };
}

function navigate(path) {
  if (path === currentPath()) return;
  history.pushState({}, '', path);
  render();
}

function navLink(path, label) {
  const active = currentPath() === path || (path === '/academy' && currentPath() === '/ctf');
  return `<a class="nav-link ${active ? 'active' : ''}" href="${path}" data-route>${label}</a>`;
}

function renderHeader() {
  const route = currentPath();
  headerRoot.innerHTML = `
    <div class="nav-shell">
      <a class="brand" href="/" data-route aria-label="AuroraDrive home"><span class="brand-mark">A</span><span>AuroraDrive<small>LAB</small></span></a>
      <nav class="nav-links" id="navLinks" aria-label="Primary navigation">
        ${navLink('/vehicles', 'Vehicles')}
        ${navLink('/charging', 'Charging')}
        ${navLink('/account', 'Owner portal')}
        ${navLink('/support', 'Support')}
        ${navLink('/recon', 'Recon')}
        ${navLink('/academy', 'Academy')}
        ${navLink('/ctf', 'CTF')}
      </nav>
      <div class="nav-tools">
        <span class="host-chip" title="Current virtual host">${escapeHtml(window.location.host || 'localhost')}</span>
        <button class="menu-toggle" id="menuToggle" aria-label="Open navigation">☰</button>
      </div>
    </div>`;
  document.getElementById('menuToggle')?.addEventListener('click', () => document.getElementById('navLinks').classList.toggle('open'));
}

function footer() {
  return `<footer class="site-footer"><div class="footer-panel"><span><strong>Authorized local practice only.</strong> AuroraDrive is a fictional, deliberately vulnerable training target.</span><span>Host: ${escapeHtml(window.location.host || 'localhost')} · ${routeLabels[currentPath()] || 'AuroraDrive'}</span></div></footer>`;
}

function page(content, className = '') {
  appRoot.innerHTML = `<div class="page ${className}">${content}</div>${footer()}`;
  appRoot.focus({ preventScroll: true });
}

function pageTitle(eyebrow, title, copy) {
  return `<section class="page-title"><div class="breadcrumb">${escapeHtml(eyebrow)}</div><h1>${title}</h1><p>${copy}</p></section>`;
}

function vehicleCard(vehicle) {
  return `<article class="vehicle-card">
    <div class="vehicle-top"><span>${escapeHtml(vehicle.trim)}</span><span>${escapeHtml(vehicle.acceleration)}</span></div>
    <h3>${escapeHtml(vehicle.model)}</h3><div class="range">${escapeHtml(vehicle.range_km)} km estimated range</div>
    <p>${escapeHtml(vehicle.summary)}</p><div class="vehicle-price">From ${money(vehicle.msrp)}</div><div class="vehicle-orb"></div>
  </article>`;
}

function loadingError(error) {
  return `<div class="alert error">Unable to load this AuroraDrive service: ${escapeHtml(error.message)}.</div>`;
}

function virtualHostPrefix() {
  // The backend allows LAB_DOMAIN to be changed. The recognised first label is
  // enough for the frontend to render the matching portal on a custom lab domain.
  const firstLabel = window.location.hostname.split('.')[0].toLowerCase();
  return ['account', 'shop', 'support', 'charging', 'api', 'partners', 'dev', 'staging', 'admin'].includes(firstLabel) ? firstLabel : '';
}

function renderServiceLanding(prefix) {
  const pages = {
    api: {
      eyebrow: 'AuroraDrive API gateway',
      title: 'Connected services for every journey.',
      copy: 'Public and authenticated APIs power vehicle, charging, account, and integration experiences.',
      endpoint: '/api/public/vehicles',
      note: 'API reference is generated from the release bundle. Authenticated and partner endpoints are separated by convention.'
    },
    partners: {
      eyebrow: 'AuroraDrive partner hub',
      title: 'Build the next mile together.',
      copy: 'Integration tools for charging operators, insurers, and fleet partners.',
      endpoint: '/api/partners/v1/fleet',
      note: 'Partner preview endpoints are provided for integration testing. Review every response header as well as its body.'
    },
    dev: {
      eyebrow: 'AuroraDrive developer preview',
      title: 'Owner web, release candidate.',
      copy: 'A non-production environment used by the owner experience engineering team.',
      endpoint: '/api/build/diagnostics',
      note: 'Preview hosts frequently expose a larger attack surface than production. Treat them as separate assets during authorized recon.'
    },
    staging: {
      eyebrow: 'AuroraDrive staging',
      title: 'Testing the road ahead.',
      copy: 'Release-candidate host for the Aurora owner portal before global rollout.',
      endpoint: '/api/debug/session-snapshot',
      note: 'This host intentionally resembles a forgotten release environment for the session-management exercise.'
    }
  };
  const pageData = pages[prefix];
  if (!pageData) return false;
  page(`${pageTitle(pageData.eyebrow, pageData.title, pageData.copy)}
    <section class="split-grid"><article class="content-card"><div class="kicker">Service status</div><h3>Operational preview</h3><p>${escapeHtml(pageData.note)}</p><div class="alert">Current virtual host: <code>${escapeHtml(window.location.host)}</code></div><a class="button-outline" data-route href="/recon">Return to recon brief</a></article><article class="content-card"><div class="kicker">Reference surface</div><h3>API endpoint</h3><p>Use your browser, proxy, or local terminal to understand normal behavior before testing this training target.</p><pre class="command">GET ${escapeHtml(pageData.endpoint)}\nHost: ${escapeHtml(window.location.host)}</pre><a class="button" href="${escapeHtml(pageData.endpoint)}" target="_blank" rel="noreferrer">Open endpoint ↗</a></article></section>`);
  return true;
}

async function renderHome() {
  if (renderServiceLanding(virtualHostPrefix())) return;
  page(`<div class="page-loader"><span class="spinner"></span> Loading vehicle systems…</div>`);
  try {
    const [{ data: vehicleData }, { data: newsData }, { data: chargingData }] = await Promise.all([
      api('/api/public/vehicles'), api('/api/public/news'), api('/api/public/charging')
    ]);
    const liveSites = chargingData.sites.filter(site => site.status === 'Available').length;
    page(`
      <section class="hero">
        <div class="hero-content">
          <div class="eyebrow"><span class="pulse"></span> The next horizon is electric</div>
          <h1>Motion, quietly reimagined.</h1>
          <p>Meet AuroraDrive: intelligent electric vehicles, a connected charging network, and an owner experience built around the road ahead.</p>
          <div class="hero-actions"><a class="button" data-route href="/vehicles">Explore vehicles <span>→</span></a><a class="button-outline" data-route href="/recon">Enter security lab <span>↗</span></a></div>
        </div>
        <aside class="hero-stats" aria-label="AuroraDrive numbers">
          <div class="hero-stat"><strong>672</strong><span>km estimated<br>range</span></div>
          <div class="hero-stat"><strong>350</strong><span>kW fast<br>charging</span></div>
          <div class="hero-stat"><strong>20</strong><span>guided CTF<br>objectives</span></div>
        </aside>
      </section>

      <section class="section"><div class="metrics"><div class="metric"><strong>4</strong><span>electric vehicle configurations</span></div><div class="metric"><strong>${liveSites}</strong><span>network sites reporting available</span></div><div class="metric"><strong>24/7</strong><span>connected owner support</span></div><div class="metric"><strong>1</strong><span>authorized local CTF target</span></div></div></section>

      <section class="section"><div class="section-header"><div><div class="kicker">Designed around distance</div><h2 class="section-heading">Find your Aurora.</h2><p class="section-copy">A focused electric lineup for city miles, long horizons, and everything between.</p></div><a href="/vehicles" data-route class="button-ghost">See all vehicles →</a></div><div class="vehicle-grid">${vehicleData.vehicles.map(vehicleCard).join('')}</div></section>

      <section class="section split-grid">
        <article class="content-card"><div class="kicker">Network status</div><h3>Charge when the road calls.</h3><p>High-power charging across the routes that matter. Live status is refreshed from our network service.</p><div class="network-list">${chargingData.sites.slice(0, 4).map(site => `<div class="network-row"><div><strong>${escapeHtml(site.city)}, ${escapeHtml(site.country)}</strong><br><span>${site.stalls} stalls · ${site.power_kw} kW</span></div><span class="status ${site.status === 'Limited' ? 'limited' : ''}">${escapeHtml(site.status)}</span></div>`).join('')}</div><a href="/charging" data-route class="button-ghost">Explore charging →</a></article>
        <article class="content-card"><div class="kicker">From Aurora journal</div><h3>Updates from the road.</h3><div class="network-list">${newsData.notices.map(item => `<div class="network-row"><div><strong>${escapeHtml(item.title)}</strong><br><span>${escapeHtml(item.body)}</span></div><span>${escapeHtml(item.published_at)}</span></div>`).join('')}</div></article>
      </section>

      <section class="section lab-callout"><div class="eyebrow"><span class="pulse"></span> Local training environment</div><h2>Learn real web-assessment workflow against a fictional EV company.</h2><p>Map virtual hosts, discover content, intercept requests, test API authorization, solve CTF flags, and progress from guided exercises to a no-spoiler CTF board.</p><div class="hero-actions"><a class="button" data-route href="/recon">Start reconnaissance</a><a class="button-outline" data-route href="/academy">Open guided academy</a></div></section>`);
  } catch (error) { page(loadingError(error)); }
}

async function renderVehicles() {
  page(pageTitle('Vehicles', 'Built for the long way around.', 'Explore the AuroraDrive lineup. The catalogue is also a realistic target for request inspection and parameter testing in the local lab.') + `<div id="vehicleContent" class="vehicle-grid"><div class="page-loader"><span class="spinner"></span></div></div>`);
  try {
    const { data } = await api('/api/public/vehicles');
    const content = document.getElementById('vehicleContent');
    content.outerHTML = `<div class="vehicle-grid">${data.vehicles.map(vehicleCard).join('')}</div>
      <section class="section content-card"><div class="kicker">Vehicle finder</div><h3>Match a configuration</h3><p>Search the catalogue by trim. In CTF mode, inspect this request instead of trusting the form.</p>
      <form id="vehicleSearchForm" class="inline-form" autocomplete="off"><input class="input" id="vehicleTrim" value="Long Range" aria-label="Vehicle trim"><button class="button compact">Search catalogue</button></form><div id="vehicleSearchResult" class="result-box"><pre>Results will appear here.</pre></div></section>`;
    document.getElementById('vehicleSearchForm')?.addEventListener('submit', vehicleSearch);
  } catch (error) { page(loadingError(error)); }
}

async function vehicleSearch(event) {
  event.preventDefault();
  const result = document.getElementById('vehicleSearchResult');
  const trim = document.getElementById('vehicleTrim').value;
  result.innerHTML = '<pre>Searching catalogue…</pre>';
  try {
    const { data } = await api(`/api/public/vehicles/search?trim=${encodeURIComponent(trim)}`);
    result.innerHTML = `<pre>${escapeHtml(JSON.stringify(data, null, 2))}</pre>`;
  } catch (error) { result.innerHTML = `<p class="error">${escapeHtml(error.message)}</p>`; }
}

async function renderCharging() {
  page(pageTitle('Charging network', 'More road. Less waiting.', 'AuroraCharge sites are designed around the journeys owners actually take.') + `<div id="chargingContent" class="split-grid"><div class="page-loader"><span class="spinner"></span></div></div>`);
  try {
    const { data } = await api('/api/public/charging');
    document.getElementById('chargingContent').outerHTML = `<section class="split-grid"><article class="content-card"><div class="kicker">Live network</div><h3>Available charging sites</h3><div class="network-list">${data.sites.map(site => `<div class="network-row"><div><strong>${escapeHtml(site.city)}, ${escapeHtml(site.country)}</strong><br><span>${site.stalls} AuroraCharge stalls · Up to ${site.power_kw} kW</span></div><span class="status ${site.status === 'Limited' ? 'limited' : ''}">${escapeHtml(site.status)}</span></div>`).join('')}</div></article><article class="content-card"><div class="kicker">At home</div><h3>Wake up ready.</h3><p>Schedule charging for off-peak hours, manage energy targets, and monitor charging history from the owner portal.</p><div class="alert">The public site shows status data only. Owner-specific charger history belongs in the authenticated account portal.</div><a class="button-outline" data-route href="/account">Open owner portal</a></article></section>`;
  } catch (error) { page(loadingError(error)); }
}

function accountLoginMarkup() {
  return `<section class="portal-grid"><aside class="portal-card"><div class="kicker">Aurora ID</div><h3>Your connected vehicle, one account.</h3><p class="helper">This local lab intentionally models a weak owner login. Never reuse real credentials here.</p><div class="alert warning">Training account: Maya Chen. The CTF exercises may require you to inspect and alter requests rather than relying on this form.</div></aside><article class="portal-card"><div class="kicker">Owner portal</div><h3>Sign in to Aurora.</h3><form id="loginForm" class="form-grid" autocomplete="off"><div class="field full"><label for="loginEmail">Email</label><input id="loginEmail" class="input" value="maya.chen@auroradrive.test" type="email"></div><div class="field full"><label for="loginPassword">Password</label><input id="loginPassword" class="input" value="northstar-2026" type="password"></div><div class="field full"><button class="button" type="submit">Sign in to owner portal →</button></div></form><div id="loginResult"></div><p class="helper">Recovery testing endpoint: <code>/api/auth/reset/verify</code></p></article></section>`;
}

async function hydrateAccount() {
  try {
    const { data } = await api('/api/account/me');
    state.account = data.account;
    return data;
  } catch (_) {
    state.account = null;
    return null;
  }
}

async function renderAccount() {
  page(pageTitle('Owner portal', 'Everything about your Aurora, in one place.', 'Review orders, invoices, charging preferences, and account controls in the fictional AuroraDrive owner experience.') + `<div id="accountShell"><div class="page-loader"><span class="spinner"></span></div></div>`);
  const accountData = await hydrateAccount();
  const shell = document.getElementById('accountShell');
  if (!accountData) {
    shell.innerHTML = accountLoginMarkup();
    document.getElementById('loginForm')?.addEventListener('submit', login);
    return;
  }
  renderAccountWorkspace(accountData);
}

async function login(event) {
  event.preventDefault();
  const result = document.getElementById('loginResult');
  result.innerHTML = '<div class="alert">Verifying owner identity…</div>';
  try {
    const { data } = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: document.getElementById('loginEmail').value, password: document.getElementById('loginPassword').value }) });
    if (!data.ok) throw new Error(data.message || 'Login failed');
    state.account = data.account;
    toast(`Signed in as ${data.account.displayName}.`);
    renderAccount();
  } catch (error) { result.innerHTML = `<div class="alert error">${escapeHtml(error.message)}</div>`; }
}

function accountTabs() {
  const tabs = [['overview', 'Overview'], ['invoices', 'Invoices'], ['profile', 'Profile'], ['wallet', 'Credits'], ['security', 'Security']];
  return `<nav class="portal-nav">${tabs.map(([id, label]) => `<button data-account-tab="${id}" class="${state.accountView === id ? 'active' : ''}">${label}</button>`).join('')}<button id="logoutButton">Sign out</button></nav>`;
}

async function renderAccountWorkspace(accountData) {
  const shell = document.getElementById('accountShell');
  shell.innerHTML = `<div class="portal-banner"><span>Signed in as <strong>${escapeHtml(accountData.account.displayName)}</strong> · ${escapeHtml(accountData.account.plan)} plan</span><code>${escapeHtml(accountData.account.email)}</code></div><section class="portal-grid"><aside class="portal-card"><div class="kicker">Owner workspace</div><h3>${escapeHtml(accountData.account.displayName)}</h3>${accountTabs()}</aside><article class="portal-card" id="accountPanel"><div class="page-loader"><span class="spinner"></span></div></article></section>`;
  shell.querySelectorAll('[data-account-tab]').forEach(button => button.addEventListener('click', () => { state.accountView = button.dataset.accountTab; renderAccountWorkspace(accountData); }));
  document.getElementById('logoutButton')?.addEventListener('click', logout);
  const panel = document.getElementById('accountPanel');
  if (state.accountView === 'overview') await renderOverview(panel, accountData);
  if (state.accountView === 'invoices') renderInvoices(panel);
  if (state.accountView === 'profile') renderProfile(panel, accountData);
  if (state.accountView === 'wallet') await renderWallet(panel);
  if (state.accountView === 'security') renderSecurity(panel);
}

async function renderOverview(panel, accountData) {
  const { data } = await api('/api/account/orders');
  panel.innerHTML = `<div class="kicker">Your garage</div><h3>Welcome back, ${escapeHtml(accountData.account.displayName)}.</h3><p class="helper">VIN ${escapeHtml(accountData.profile.vehicle_vin)} · Preferred charging ${escapeHtml(accountData.profile.preferred_charger)}</p><div class="network-list">${data.orders.map(order => `<div class="data-row"><div><strong>${escapeHtml(order.vehicle_model)}</strong><br><span>${escapeHtml(order.reservation_code)} · ${escapeHtml(order.delivery_window)}</span></div><span class="status">${escapeHtml(order.state)}</span></div>`).join('')}</div>${accountData.account.ctfFlag ? `<div class="alert success">Executive account context: <code>${escapeHtml(accountData.account.ctfFlag)}</code></div>` : ''}<div class="alert">Lab note: account pages intentionally contain authorization exercises. Use only these seeded AuroraDrive records.</div>`;
}

function renderInvoices(panel) {
  panel.innerHTML = `<div class="kicker">Billing centre</div><h3>Invoices and purchase records</h3><p class="helper">Open a known invoice. Advanced learners can inspect how the object identifier is authorized.</p><form id="invoiceForm" class="inline-form"><input id="invoiceId" class="input" type="number" value="501" min="1" aria-label="Invoice ID"><button class="button compact">Open invoice</button></form><div id="invoiceResult" class="result-box"><pre>Invoice data will appear here.</pre></div>`;
  document.getElementById('invoiceForm').addEventListener('submit', invoiceLookup);
}

async function invoiceLookup(event) {
  event.preventDefault();
  const result = document.getElementById('invoiceResult');
  result.innerHTML = '<pre>Loading invoice…</pre>';
  try {
    const { data } = await api(`/api/account/invoices/${encodeURIComponent(document.getElementById('invoiceId').value)}`);
    result.innerHTML = `<pre>${escapeHtml(JSON.stringify(data, null, 2))}</pre>`;
  } catch (error) { result.innerHTML = `<p class="error">${escapeHtml(error.message)}</p>`; }
}

function renderProfile(panel, accountData) {
  panel.innerHTML = `<div class="kicker">Account profile</div><h3>Personalize your owner space</h3><form id="profileForm" class="form-grid"><div class="field"><label for="profileName">Display name</label><input id="profileName" class="input" value="${escapeHtml(accountData.account.displayName)}"></div><div class="field"><label for="profilePlan">Plan</label><select id="profilePlan" class="select"><option ${accountData.account.plan === 'Core' ? 'selected' : ''}>Core</option><option ${accountData.account.plan === 'Performance' ? 'selected' : ''}>Performance</option><option ${accountData.account.plan === 'Signature' ? 'selected' : ''}>Signature</option></select></div><div class="field full"><button class="button">Save profile</button></div></form><div id="profileResult"></div><p class="helper">The UI submits only these fields. Inspect the JSON API for the mass-assignment exercise.</p>`;
  document.getElementById('profileForm').addEventListener('submit', saveProfile);
}

async function saveProfile(event) {
  event.preventDefault();
  const result = document.getElementById('profileResult');
  try {
    const { data } = await api('/api/account/profile', { method: 'PATCH', body: JSON.stringify({ display_name: document.getElementById('profileName').value, plan: document.getElementById('profilePlan').value }) });
    state.account = data.account;
    result.innerHTML = `<div class="alert success">Profile saved.</div>`;
    toast('Owner profile updated.');
  } catch (error) { result.innerHTML = `<div class="alert error">${escapeHtml(error.message)}</div>`; }
}

async function renderWallet(panel) {
  const { data } = await api('/api/wallet');
  panel.innerHTML = `<div class="kicker">Referral credits</div><h3>${data.balance} credits available</h3><p class="helper">Successful withdrawal events: ${data.successfulWithdrawals}. This is a lab simulation; credits have no monetary value.</p><form id="withdrawForm" class="inline-form"><input id="withdrawAmount" class="input" value="30" type="number" min="1" aria-label="Credit amount"><button class="button compact">Withdraw once</button><button class="button danger compact" type="button" id="raceButton">Send 5 concurrently</button></form><div id="walletResult" class="result-box"><pre>${data.flag ? `CTF flag: ${data.flag}` : 'Use the normal flow, then analyze its concurrency behavior.'}</pre></div><div class="button-row"><button class="button-outline compact" id="walletRefresh">Refresh balance</button><button class="button-ghost compact" id="walletReset">Reset lab wallet</button></div>`;
  document.getElementById('withdrawForm').addEventListener('submit', withdrawOnce);
  document.getElementById('raceButton').addEventListener('click', raceWithdraw);
  document.getElementById('walletRefresh').addEventListener('click', () => renderAccount());
  document.getElementById('walletReset').addEventListener('click', resetWallet);
}

async function withdrawOnce(event) {
  event.preventDefault();
  await walletRequest(1);
}

async function raceWithdraw() {
  await walletRequest(5);
}

async function walletRequest(times) {
  const result = document.getElementById('walletResult');
  const amount = Number(document.getElementById('withdrawAmount').value);
  result.innerHTML = `<pre>Sending ${times} request${times > 1 ? 's' : ''}…</pre>`;
  try {
    const responses = await Promise.all(Array.from({ length: times }, () => api('/api/wallet/withdraw', { method: 'POST', body: JSON.stringify({ amount }) }).then(value => value.data)));
    result.innerHTML = `<pre>${escapeHtml(JSON.stringify(responses, null, 2))}\n\nThe server writes after a deliberate delay. Refresh after a moment to inspect settled state.</pre>`;
  } catch (error) { result.innerHTML = `<p class="error">${escapeHtml(error.message)}</p>`; }
}

async function resetWallet() {
  try { await api('/api/wallet/reset', { method: 'POST', body: '{}' }); toast('Wallet reset to 100 credits.'); renderAccount(); } catch (error) { toast(error.message, 'error'); }
}

function renderSecurity(panel) {
  panel.innerHTML = `<div class="kicker">Security & sessions</div><h3>Owner access token</h3><p class="helper">Generate a normal owner token, inspect its format, or use this page with your intercepting proxy.</p><div class="button-row"><button class="button compact" id="issueToken">Create owner token</button><button class="button-outline compact" id="verifyToken">Verify pasted token</button></div><div class="field" style="margin-top:13px"><label for="tokenInput">Access token</label><textarea class="textarea" id="tokenInput" placeholder="Paste token here"></textarea></div><div id="tokenResult" class="result-box"><pre>Token verification output will appear here.</pre></div>`;
  document.getElementById('issueToken').addEventListener('click', issueToken);
  document.getElementById('verifyToken').addEventListener('click', verifyToken);
}

async function issueToken() {
  const result = document.getElementById('tokenResult');
  try {
    const { data } = await api('/api/auth/token', { method: 'POST', body: '{}' });
    document.getElementById('tokenInput').value = data.token;
    result.innerHTML = `<p class="success">Issued ${escapeHtml(data.algorithm)} token.</p>`;
  } catch (error) { result.innerHTML = `<p class="error">${escapeHtml(error.message)}</p>`; }
}

async function verifyToken() {
  const result = document.getElementById('tokenResult');
  try {
    const { data } = await api('/api/auth/token/verify', { method: 'POST', body: JSON.stringify({ token: document.getElementById('tokenInput').value }) });
    result.innerHTML = `<pre>${escapeHtml(JSON.stringify(data, null, 2))}</pre>`;
  } catch (error) { result.innerHTML = `<p class="error">${escapeHtml(error.message)}</p>`; }
}

async function logout() {
  await api('/api/auth/logout', { method: 'POST', body: '{}' });
  state.account = null;
  toast('Signed out from owner portal.');
  renderAccount();
}

async function renderSupport() {
  page(pageTitle('Owner support', 'People who know your vehicle.', 'Open a request, review the owner-care queue, and use this page only for your local XSS training exercises.') + `<section class="split-grid"><article class="content-card"><div class="kicker">New support request</div><h3>How can we help?</h3><form id="ticketForm" class="form-grid"><div class="field full"><label for="ticketSubject">Subject</label><input id="ticketSubject" class="input" placeholder="e.g. Mobile key pairing"></div><div class="field full"><label for="ticketMessage">Message</label><textarea id="ticketMessage" class="textarea" placeholder="Describe what you are seeing…"></textarea></div><div class="field full"><button class="button">Send request</button></div></form><div id="ticketResult"></div><p class="helper">This training queue intentionally renders messages unsafely. Use harmless proof-of-execution payloads only.</p></article><article class="content-card"><div class="kicker">Agent queue</div><h3>Recent conversations</h3><div id="ticketList" class="ticket-list"><div class="page-loader"><span class="spinner"></span></div></div></article></section>`);
  document.getElementById('ticketForm').addEventListener('submit', submitTicket);
  await loadTickets();
}

async function loadTickets() {
  const list = document.getElementById('ticketList');
  try {
    const { data } = await api('/api/support/tickets');
    // Intentional XSS sink for the stored-XSS lesson: ticket.message is NOT escaped.
    list.innerHTML = data.tickets.map(ticket => `<article class="ticket"><div class="ticket-head"><span>${escapeHtml(ticket.display_name)}</span><span>${escapeHtml(ticket.status)} · ${escapeHtml(ticket.created_at.slice(0, 10))}</span></div><h4>${escapeHtml(ticket.subject)}</h4><div class="ticket-message">${ticket.message}</div></article>`).join('');
  } catch (error) { list.innerHTML = `<div class="alert error">${escapeHtml(error.message)}</div>`; }
}

async function submitTicket(event) {
  event.preventDefault();
  const result = document.getElementById('ticketResult');
  try {
    const { data } = await api('/api/support/tickets', { method: 'POST', body: JSON.stringify({ subject: document.getElementById('ticketSubject').value, message: document.getElementById('ticketMessage').value }) });
    result.innerHTML = `<div class="alert success">Request #${data.id} added to the owner-care queue.</div>`;
    document.getElementById('ticketForm').reset();
    loadTickets();
  } catch (error) { result.innerHTML = `<div class="alert error">${escapeHtml(error.message)}</div>`; }
}

function renderConfigurator() {
  page(pageTitle('Astra S configurator', 'Make it unmistakably yours.', 'Create a shareable configuration. The fragment preview below is intentionally unsafe for the DOM-XSS exercise.') + `<section class="configurator"><div class="configurator-copy"><div class="kicker">Astra S · Performance</div><h2>Every detail, in your direction.</h2><p>Graphite exterior, cyan accent lighting, and an adaptive electric drive system.</p><div class="hash-preview" id="hashPreview">No shared configuration message is present.</div><p class="helper">Share-link preview reads from <code>location.hash</code>. This is deliberately vulnerable inside the local CTF target.</p></div><div class="configurator-car" aria-hidden="true"></div></section><section class="section content-card"><div class="kicker">Share configuration</div><h3>Send a preview link</h3><p>Change the text below to update the URL fragment. Then inspect the data flow in your browser developer tools or proxy.</p><form id="hashForm" class="inline-form"><input id="hashInput" class="input" placeholder="Message for the shared configuration"><button class="button compact">Update share link</button></form></section>`);
  const renderHash = () => {
    const raw = window.location.hash.slice(1);
    const preview = document.getElementById('hashPreview');
    if (!raw) { preview.innerHTML = 'No shared configuration message is present.'; return; }
    try { preview.innerHTML = decodeURIComponent(raw); } catch (_) { preview.innerHTML = raw; }
  };
  renderHash();
  window.onhashchange = renderHash;
  document.getElementById('hashForm').addEventListener('submit', event => {
    event.preventDefault();
    window.location.hash = encodeURIComponent(document.getElementById('hashInput').value);
  });
}

async function loadChallenges() {
  const { data } = await api('/api/ctf/challenges');
  state.challenges = data.challenges;
  state.solved = data.solved;
  return data;
}

function challengeCard(challenge, mode = 'guided') {
  const solved = state.solved.includes(challenge.id);
  return `<article class="challenge-card ${solved ? 'solved' : ''}"><div class="challenge-meta"><span>#${String(challenge.number).padStart(2, '0')} · ${escapeHtml(challenge.category)}</span><span class="difficulty ${escapeHtml(challenge.difficulty)}">${escapeHtml(challenge.difficulty)}</span></div><h3>${escapeHtml(challenge.title)}</h3><p>${escapeHtml(challenge.summary)}</p><div class="challenge-host">${escapeHtml(challenge.host)}${challenge.entry ? escapeHtml(challenge.entry) : ''}</div><div class="challenge-actions">${solved ? '<span class="solved-label">✓ CTF solved</span>' : '<span></span>'}${mode === 'guided' ? `<button class="button-outline compact" data-guide="${escapeHtml(challenge.id)}">Open guide</button>` : `<button class="button-outline compact" data-copy-target="${escapeHtml(challenge.host)}${escapeHtml(challenge.entry)}">Copy target</button>`}</div></article>`;
}

async function renderAcademy() {
  page(pageTitle('Guided academy', 'Build a real testing methodology.', 'Each exercise tells you where to start and what to validate—but never asks you to leave your own AuroraDrive Lab.') + `<div id="academyContent"><div class="page-loader"><span class="spinner"></span></div></div>`);
  try {
    await loadChallenges();
    renderAcademyContent();
  } catch (error) { document.getElementById('academyContent').innerHTML = loadingError(error); }
}

function renderAcademyContent() {
  const categories = ['All', ...new Set(state.challenges.map(challenge => challenge.category))];
  const current = document.getElementById('academyContent');
  current.innerHTML = `<section class="lab-callout"><div class="eyebrow"><span class="pulse"></span> A repeatable workflow</div><h2>Discover → understand → validate → document.</h2><p>Use Guide mode when you are learning. Move to CTF mode when you want only an objective and a target surface. Flags are stored in your browser session for this running lab.</p><div class="hero-actions"><a href="/recon" data-route class="button">Open recon brief</a><a href="/ctf" data-route class="button-outline">Switch to CTF mode</a></div></section><section class="section"><div class="challenge-toolbar"><div class="filter-bar" id="academyFilters">${categories.map((category, index) => `<button class="filter ${index === 0 ? 'active' : ''}" data-filter="${escapeHtml(category)}">${escapeHtml(category)}</button>`).join('')}</div><span class="progress-chip">${state.solved.length}/${state.challenges.length} flags submitted</span></div><div id="academyGrid" class="challenge-grid">${state.challenges.map(challenge => challengeCard(challenge, 'guided')).join('')}</div></section>`;
  current.querySelectorAll('[data-guide]').forEach(button => button.addEventListener('click', () => showGuide(button.dataset.guide)));
  current.querySelectorAll('[data-filter]').forEach(button => button.addEventListener('click', () => {
    current.querySelectorAll('[data-filter]').forEach(item => item.classList.remove('active'));
    button.classList.add('active');
    const chosen = button.dataset.filter;
    document.getElementById('academyGrid').innerHTML = state.challenges.filter(challenge => chosen === 'All' || challenge.category === chosen).map(challenge => challengeCard(challenge, 'guided')).join('');
    current.querySelectorAll('[data-guide]').forEach(item => item.addEventListener('click', () => showGuide(item.dataset.guide)));
  }));
}

function showGuide(id) {
  const challenge = state.challenges.find(item => item.id === id);
  if (!challenge) return;
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.innerHTML = `<section class="modal" role="dialog" aria-modal="true" aria-label="Guide for ${escapeHtml(challenge.title)}"><header class="modal-header"><div><div class="kicker">Challenge #${String(challenge.number).padStart(2, '0')} · ${escapeHtml(challenge.difficulty)}</div><h2>${escapeHtml(challenge.title)}</h2></div><button class="modal-close" aria-label="Close guide">×</button></header><div class="modal-body"><p>${escapeHtml(challenge.summary)}</p><div class="alert warning">Scope: test only your own local <code>*.auroradrive.test</code> lab instance. Do not reuse these techniques against websites without explicit authorization.</div><div class="scope-row">Host: ${escapeHtml(challenge.host)}</div><div class="scope-row">Starting surface: ${escapeHtml(challenge.entry)}</div><h3>Suggested learning path</h3><ol class="guide-steps">${challenge.guide.map(step => `<li>${escapeHtml(step)}</li>`).join('')}</ol><div class="button-row"><button class="button" data-guide-target>Copy target</button><button class="button-outline" data-guide-route>Open matching page</button></div></div></section>`;
  document.body.appendChild(modal);
  const close = () => modal.remove();
  modal.querySelector('.modal-close').addEventListener('click', close);
  modal.addEventListener('click', event => { if (event.target === modal) close(); });
  modal.querySelector('[data-guide-target]').addEventListener('click', async () => {
    await copyText(`http://${challenge.host}${challenge.entry}`);
    toast('Target copied. Add the host mapping first if you are using a Kali VM.');
  });
  modal.querySelector('[data-guide-route]').addEventListener('click', () => { close(); navigate(routeForChallenge(challenge)); });
}

function routeForChallenge(challenge) {
  if (challenge.category === 'Reconnaissance') return '/recon';
  if (challenge.category === 'Cross-site scripting') return challenge.id === 'dom-xss' ? '/configurator' : '/support';
  if (challenge.host.startsWith('account.')) return '/account';
  if (challenge.host.startsWith('shop.')) return '/vehicles';
  if (challenge.host.startsWith('support.')) return '/support';
  return '/ctf';
}

async function renderCtf() {
  page(pageTitle('AuroraDrive CTF', 'No spoilers. Just scope and objectives.', 'Choose a challenge, work from reconnaissance through proof, and submit the flag you find. This scoreboard is local to your browser session.') + `<div id="ctfContent"><div class="page-loader"><span class="spinner"></span></div></div>`);
  try {
    await loadChallenges();
    const root = document.getElementById('ctfContent');
    root.innerHTML = `<section class="ctf-submit"><h3>Submit a CTF flag</h3><p>Flags use the format <code>AURORA{...}</code>. Solved challenges persist until the lab server is reset.</p><form class="inline-form" id="flagForm"><input id="flagInput" class="input" placeholder="AURORA{flag_here}" autocomplete="off"><button class="button">Submit flag</button></form><div id="flagResult"></div></section><section class="section"><div class="challenge-toolbar"><div class="filter-bar" id="ctfFilters"><button class="filter active" data-ctf-filter="all">All objectives</button><button class="filter" data-ctf-filter="easy">Easy</button><button class="filter" data-ctf-filter="medium">Medium</button><button class="filter" data-ctf-filter="hard">Hard</button></div><span class="progress-chip">${state.solved.length}/${state.challenges.length} captured</span></div><div id="ctfGrid" class="challenge-grid">${state.challenges.map(challenge => challengeCard(challenge, 'ctf')).join('')}</div></section>`;
    document.getElementById('flagForm').addEventListener('submit', submitFlag);
    attachCopyButtons(root);
    root.querySelectorAll('[data-ctf-filter]').forEach(button => button.addEventListener('click', () => {
      root.querySelectorAll('[data-ctf-filter]').forEach(item => item.classList.remove('active'));
      button.classList.add('active');
      const filter = button.dataset.ctfFilter;
      document.getElementById('ctfGrid').innerHTML = state.challenges.filter(challenge => filter === 'all' || challenge.difficulty === filter).map(challenge => challengeCard(challenge, 'ctf')).join('');
      attachCopyButtons(root);
    }));
  } catch (error) { document.getElementById('ctfContent').innerHTML = loadingError(error); }
}

function attachCopyButtons(root) {
  root.querySelectorAll('[data-copy-target]').forEach(button => button.addEventListener('click', () => copyText(button.dataset.copyTarget).then(() => toast('Target surface copied.'))));
}

async function submitFlag(event) {
  event.preventDefault();
  const result = document.getElementById('flagResult');
  try {
    const { data } = await api('/api/ctf/submit', { method: 'POST', body: JSON.stringify({ flag: document.getElementById('flagInput').value }) });
    if (!data.ok) throw new Error(data.message);
    state.solved = data.solved;
    result.innerHTML = `<div class="alert success">✓ ${escapeHtml(data.message)}</div>`;
    toast(data.message);
    window.setTimeout(renderCtf, 450);
  } catch (error) { result.innerHTML = `<div class="alert error">${escapeHtml(error.message)}</div>`; }
}

async function renderRecon() {
  page(pageTitle('Reconnaissance brief', 'Start with scope, not exploits.', 'This page gives you a repeatable, authorized methodology for practicing from Kali Linux against your own local AuroraDrive target.') + `<div id="reconContent"><div class="page-loader"><span class="spinner"></span></div></div>`);
  try {
    const { data } = await api('/api/recon/brief');
    const hostLines = `# Replace HOST_IP with your laptop's reachable IP\nHOST_IP auroradrive.test www.auroradrive.test account.auroradrive.test shop.auroradrive.test support.auroradrive.test charging.auroradrive.test api.auroradrive.test partners.auroradrive.test dev.auroradrive.test staging.auroradrive.test admin.auroradrive.test`;
    document.getElementById('reconContent').innerHTML = `<section class="guide-layout"><article class="guide-panel"><div class="kicker">Scope of engagement</div><h2>What is in scope</h2><p>Only attack a copy of this application that you started yourself. The app permits virtual hosts on the fictional AuroraDrive domain and an internal localhost-only metadata service.</p><div class="scope-list">${data.scope.map(item => `<div class="scope-row">${escapeHtml(item)}</div>`).join('')}</div><h3 style="margin-top:22px">Suggested methodology</h3><ol class="guide-steps">${data.suggestedOrder.map(step => `<li>${escapeHtml(step)}</li>`).join('')}</ol></article><aside class="guide-panel"><div class="kicker">Safety first</div><h2>Before opening Kali</h2><p>Use a host-only or NAT VirtualBox network. Confirm the URL points to your laptop, not a public domain.</p><div class="alert warning">The internal metadata service is intentionally bound to <code>127.0.0.1:3001</code>. It is reachable only through the lab's SSRF exercise.</div><a href="/academy" data-route class="button-outline">Open guided objectives</a></aside></section><section class="section split-grid"><article class="content-card"><button class="copy-button" data-copy="${escapeHtml(hostLines)}">Copy</button><div class="kicker">Kali host mapping</div><h3>Map the fictional subdomains</h3><p>Add your laptop's VirtualBox-reachable IP to Kali's <code>/etc/hosts</code>.</p><pre class="command">${escapeHtml(hostLines)}</pre></article><article class="content-card"><button class="copy-button" data-copy="ffuf -u http://HOST_IP:3000/ -H 'Host: FUZZ.auroradrive.test' -w /usr/share/seclists/Discovery/DNS/subdomains-top1million-5000.txt -fs 35">Copy</button><div class="kicker">Virtual-host discovery</div><h3>Recon example</h3><p>After confirming your scope, use a host-header fuzzing workflow. Adjust the response size/filter to your local target.</p><pre class="command">ffuf -u http://HOST_IP:3000/ \\
  -H 'Host: FUZZ.auroradrive.test' \\
  -w /usr/share/seclists/Discovery/DNS/subdomains-top1million-5000.txt</pre></article></section><section class="section split-grid"><article class="content-card"><div class="kicker">Content discovery</div><h3>Look for clues before fuzzing.</h3><p>Start with <code>/robots.txt</code>, <code>/sitemap.xml</code>, response headers, JavaScript bundles, and then use a targeted directory wordlist. The application includes intentional artifacts for this workflow.</p><pre class="command">curl -i http://HOST_IP:3000/robots.txt\nferoxbuster -u http://HOST_IP:3000 -w /usr/share/seclists/Discovery/Web-Content/common.txt</pre></article><article class="content-card"><div class="kicker">Report mindset</div><h3>Capture evidence, not just flags.</h3><p>For every finding, record the exact endpoint, precondition, request, response, impact, remediation, and a screenshot. The Academy guides map each objective to its learning goal.</p><a href="/ctf" data-route class="button">Enter CTF mode</a></article></section>`;
    document.querySelectorAll('[data-copy]').forEach(button => button.addEventListener('click', () => copyText(button.dataset.copy).then(() => toast('Command copied. Replace HOST_IP before using it.'))));
  } catch (error) { document.getElementById('reconContent').innerHTML = loadingError(error); }
}

async function copyText(value) {
  try { await navigator.clipboard.writeText(value); } catch (_) { toast('Clipboard access was blocked. Select and copy the text manually.', 'error'); }
}

async function renderHostPortal() {
  const portalMap = {
    account: '/account',
    shop: '/vehicles',
    support: '/support',
    charging: '/charging'
  };
  const matchingPath = portalMap[virtualHostPrefix()];
  if (matchingPath && currentPath() === '/') {
    history.replaceState({}, '', matchingPath);
  }
}

async function render() {
  window.onhashchange = null;
  await renderHostPortal();
  renderHeader();
  const path = currentPath();
  const handlers = {
    '/': renderHome,
    '/vehicles': renderVehicles,
    '/charging': renderCharging,
    '/account': renderAccount,
    '/support': renderSupport,
    '/configurator': renderConfigurator,
    '/recon': renderRecon,
    '/academy': renderAcademy,
    '/ctf': renderCtf
  };
  const handler = handlers[path] || renderHome;
  handler();
}

document.addEventListener('click', event => {
  const link = event.target.closest('a[data-route]');
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  navigate(link.getAttribute('href'));
});
window.addEventListener('popstate', render);
render();
