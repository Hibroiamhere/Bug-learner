let lab = null;
let progress = {};

async function init() {
  const labId = window.location.pathname.split('/lab/')[1];
  const [labsRes, progressRes] = await Promise.all([
    fetch('/api/labs'),
    fetch('/api/progress')
  ]);
  const labs = await labsRes.json();
  progress = await progressRes.json();
  lab = labs.find(l => l.id === labId);

  if (!lab) {
    document.getElementById('labPage').innerHTML = '<div class="lab-loading">Lab not found. <a href="/">Go back</a></div>';
    return;
  }

  document.getElementById('labBreadcrumb').textContent = `${lab.category} → ${lab.title}`;
  document.title = `BugLearner - ${lab.title}`;
  renderLab();
}

function renderLab() {
  const solved = progress[lab.id]?.solved;
  const diffColor = { easy: 'var(--green)', medium: 'var(--yellow)', hard: 'var(--red)' }[lab.difficulty];
  const catClass = { 'XSS':'cat-xss','SQL Injection':'cat-sqli','IDOR':'cat-idor','CSRF':'cat-csrf','Authentication':'cat-auth','SSRF':'cat-ssrf','Command Injection':'cat-cmdi','Path Traversal':'cat-path','Info Disclosure':'cat-info','Race Condition':'cat-race' }[lab.category] || 'cat-xss';

  let html = `
    <div class="lab-header">
      <div class="lab-header-top">
        <span class="lab-category ${catClass}">${lab.category}</span>
        <span class="diff-badge diff-${lab.difficulty}">${lab.difficulty}</span>
      </div>
      <h2>${lab.title}</h2>
      <p class="lab-desc">${lab.description}</p>
    </div>

    <div class="lab-hints">
      <button class="hint-toggle" onclick="toggleHint()">💡 Hint</button>
      <button class="solution-toggle" onclick="toggleSolution()">🔑 Solution</button>
      <div class="hint-box" id="hintBox">💡 ${lab.hint}</div>
      <div class="solution-box" id="solutionBox">🔑 ${lab.solution}</div>
    </div>

    <div class="lab-body">
      <div class="lab-interact" id="labInteract">
        ${getLabContent()}
      </div>
    </div>

    <div class="solve-section">
      ${solved ? '<span class="solved-badge">✓ Solved</span>' : `<button class="lab-btn" onclick="markSolved()">✓ Mark as Solved</button>`}
      <button class="lab-btn secondary" onclick="location.href='/'">← All Labs</button>
    </div>
  `;

  document.getElementById('labPage').innerHTML = html;

  // Post-render hooks
  if (lab.type === 'stored-xss') loadComments();
  if (lab.type === 'idor-profile') loadProfile();
  if (lab.type === 'idor-admin') loadAdminPanel();
  if (lab.type === 'idor-apikey') loadApiKey();
  if (lab.type === 'csrf-email') loadCsrfProfile();
  if (lab.type === 'info-disclosure') loadInfoDisclosure();
  if (lab.type === 'race-condition') loadRaceBalance();
  if (lab.type === 'auth-brute') setupBruteForce();
  if (lab.type === 'auth-jwt') setupJwt();
  if (lab.type === 'auth-session') setupSession();
}

function getLabContent() {
  switch (lab.type) {
    case 'html':
      return `
        <h3>Search</h3>
        <div class="lab-form">
          <input class="lab-input" id="xssInput" placeholder="Enter your name..." value="">
          <button class="lab-btn" onclick="doReflectedXss()">Search</button>
        </div>
        <div class="lab-result" id="xssResult"></div>
      `;

    case 'stored-xss':
      return `
        <h3>Comments</h3>
        <div class="lab-form-2col">
          <div><label class="lab-label">Author</label><input class="lab-input" id="commentAuthor" placeholder="Your name"></div>
          <div><label class="lab-label">Comment</label><input class="lab-input" id="commentText" placeholder="Your comment..."></div>
        </div>
        <button class="lab-btn" onclick="postComment()">Post</button>
        <button class="lab-btn secondary" onclick="clearComments()">Clear All</button>
        <div class="lab-result" id="commentsResult"><ul class="comment-list" id="commentList"></ul></div>
      `;

    case 'dom-xss':
      return `
        <h3>DOM XSS</h3>
        <p style="font-size:13px;color:var(--text2);margin-bottom:12px">The page renders content from the URL hash fragment. Try adding <code>#&lt;img src=x onerror=alert(1)&gt;</code> to the URL.</p>
        <div class="lab-result" id="domResult">The page will render whatever is in the hash here.</div>
        <div style="margin-top:8px;font-size:11px;color:var(--text3)">Current hash: <span id="hashDisplay">(none)</span></div>
      `;

    case 'sqli-login':
      return `
        <h3>Login</h3>
        <div class="lab-form-2col">
          <div><label class="lab-label">Username</label><input class="lab-input" id="sqliUser" placeholder="admin"></div>
          <div><label class="lab-label">Password</label><input class="lab-input" id="sqliPass" placeholder="password"></div>
        </div>
        <button class="lab-btn" onclick="doSqliLogin()">Login</button>
        <div class="lab-result" id="sqliResult"></div>
      `;

    case 'sqli-union':
      return `
        <h3>Product Category</h3>
        <div class="lab-form">
          <input class="lab-input" id="sqliCat" placeholder="electronics" value="electronics">
          <button class="lab-btn" onclick="doSqliUnion()">Search</button>
        </div>
        <div class="lab-result" id="sqliUnionResult"></div>
      `;

    case 'sqli-blind':
      return `
        <h3>User Lookup</h3>
        <p style="font-size:13px;color:var(--text2);margin-bottom:12px">Only returns "exists" or "not found". Extract data blindly.</p>
        <div class="lab-form">
          <input class="lab-input" id="sqliBlindId" placeholder="1" value="1">
          <button class="lab-btn" onclick="doSqliBlind()">Check</button>
        </div>
        <div class="lab-result" id="sqliBlindResult"></div>
      `;

    case 'idor-profile':
      return `
        <h3>My Profile</h3>
        <div class="lab-form">
          <label class="lab-label" style="margin-right:8px">User ID:</label>
          <input class="lab-input" id="idorId" type="number" value="2" min="1" max="10" style="width:80px">
          <button class="lab-btn" onclick="loadProfile()">View Profile</button>
        </div>
        <div class="lab-result" id="idorResult"></div>
      `;

    case 'idor-admin':
      return `
        <h3>Admin Panel</h3>
        <p style="font-size:13px;color:var(--text2);margin-bottom:12px">Access denied to non-admins. Your current role cookie: <span id="roleCookie" style="color:var(--cyan)">(checking...)</span></p>
        <button class="lab-btn" onclick="loadAdminPanel()">Load Admin Users</button>
        <div class="lab-result" id="idorAdminResult"></div>
      `;

    case 'idor-apikey':
      return `
        <h3>API Key Lookup</h3>
        <div class="lab-form">
          <label class="lab-label" style="margin-right:8px">User ID:</label>
          <input class="lab-input" id="idorApiId" type="number" value="2" min="1" max="10" style="width:80px">
          <button class="lab-btn" onclick="loadApiKey()">Get API Key</button>
        </div>
        <div class="lab-result" id="idorApiKeyResult"></div>
      `;

    case 'csrf-email':
      return `
        <h3>My Email</h3>
        <div id="csrfCurrentEmail" style="margin-bottom:12px"></div>
        <div class="lab-form">
          <input class="lab-input" id="csrfEmail" placeholder="new@email.com">
          <button class="lab-btn" onclick="doCsrfEmail()">Change Email</button>
        </div>
        <div class="lab-result" id="csrfResult"></div>
      `;

    case 'csrf-weak':
      return `
        <h3>Transfer Funds</h3>
        <div class="lab-form-2col">
          <div><label class="lab-label">To</label><input class="lab-input" id="csrfTo" placeholder="attacker@evil.com"></div>
          <div><label class="lab-label">Amount</label><input class="lab-input" id="csrfAmt" type="number" placeholder="100"></div>
        </div>
        <button class="lab-btn" onclick="doCsrfWeak()">Transfer</button>
        <div class="lab-result" id="csrfWeakResult"></div>
      `;

    case 'auth-brute':
      return `
        <h3>Login (No Rate Limit)</h3>
        <div class="lab-form-2col">
          <div><label class="lab-label">Username</label><input class="lab-input" id="bruteUser" value="admin"></div>
          <div><label class="lab-label">Password</label><input class="lab-input" id="brutePass" type="number" placeholder="3-digit PIN"></div>
        </div>
        <button class="lab-btn" onclick="doBruteSingle()">Try</button>
        <button class="lab-btn danger" onclick="doBruteForce()">⚡ Brute Force (100-999)</button>
        <div class="lab-result" id="bruteResult"></div>
        <div class="terminal" id="bruteTerminal" style="display:none"></div>
      `;

    case 'auth-jwt':
      return `
        <h3>JWT Verification</h3>
        <div style="margin-bottom:12px">
          <p style="font-size:13px;color:var(--text2)">Login first to get a token, then try forging an admin token.</p>
          <div class="lab-form-2col" style="margin-top:8px">
            <div><label class="lab-label">Username</label><input class="lab-input" id="jwtUser" value="user"></div>
            <div><label class="lab-label">Password</label><input class="lab-input" id="jwtPass" value="password123"></div>
          </div>
          <button class="lab-btn" onclick="doJwtLogin()">Login</button>
        </div>
        <div class="lab-form" style="margin-top:12px">
          <input class="lab-input" id="jwtToken" placeholder="Paste or forge a JWT token...">
          <button class="lab-btn" onclick="doJwtVerify()">Verify Token</button>
        </div>
        <button class="lab-btn secondary" onclick="forgeJwtNone()" style="margin-top:8px">🔧 Forge "none" Algorithm Token</button>
        <div class="lab-result" id="jwtResult"></div>
      `;

    case 'auth-session':
      return `
        <h3>Session Login</h3>
        <div class="lab-form-2col">
          <div><label class="lab-label">Username</label><input class="lab-input" id="sessionUser" value="user"></div>
          <div><label class="lab-label">Password</label><input class="lab-input" id="sessionPass" value="password123"></div>
        </div>
        <button class="lab-btn" onclick="doSessionLogin()">Login</button>
        <button class="lab-btn secondary" onclick="doSessionList()">🔍 List All Sessions</button>
        <div class="cookie-display" id="sessionCookie">Cookie: (none)</div>
        <div class="lab-form" style="margin-top:8px">
          <input class="lab-input" id="hijackSession" placeholder="Paste session_id to hijack...">
          <button class="lab-btn danger" onclick="doSessionHijack()">Hijack</button>
        </div>
        <div class="lab-result" id="sessionResult"></div>
      `;

    case 'ssrf-fetch':
      return `
        <h3>URL Fetcher</h3>
        <div class="lab-form">
          <input class="lab-input" id="ssrfUrl" placeholder="https://example.com" value="http://localhost:3000/internal/admin-secrets">
          <button class="lab-btn" onclick="doSsrf()">Fetch</button>
        </div>
        <div class="lab-result" id="ssrfResult"></div>
      `;

    case 'ssrf-internal':
      return `
        <h3>URL Fetcher (Filtered)</h3>
        <p style="font-size:12px;color:var(--text3);margin-bottom:12px">Google & Facebook are blocked. Try bypassing the filter.</p>
        <div class="lab-form">
          <input class="lab-input" id="ssrfFilteredUrl" placeholder="https://example.com" value="http://127.0.0.1:3000/internal/admin-secrets">
          <button class="lab-btn" onclick="doSsrfFiltered()">Fetch</button>
        </div>
        <div class="lab-result" id="ssrfFilteredResult"></div>
      `;

    case 'cmdi':
      return `
        <h3>Ping Host</h3>
        <div class="lab-form">
          <input class="lab-input" id="cmdiHost" placeholder="127.0.0.1" value="127.0.0.1">
          <button class="lab-btn" onclick="doCmdi()">Ping</button>
        </div>
        <div class="lab-result" id="cmdiResult"></div>
      `;

    case 'path-traversal':
      return `
        <h3>File Viewer</h3>
        <p style="font-size:12px;color:var(--text3);margin-bottom:12px">Reads files from /public/files/. Try escaping the directory.</p>
        <div class="lab-form">
          <input class="lab-input" id="pathFile" placeholder="readme.txt" value="readme.txt">
          <button class="lab-btn" onclick="doPathTraversal()">Read</button>
        </div>
        <div class="lab-result" id="pathResult"></div>
      `;

    case 'info-disclosure':
      return `
        <h3>API Explorer</h3>
        <div class="lab-btn-group">
          <button class="lab-btn" onclick="loadInfoUsers()">📋 GET /users</button>
          <button class="lab-btn secondary" onclick="loadInfoConfig()">⚙️ GET /config</button>
        </div>
        <div class="lab-result" id="infoResult"></div>
      `;

    case 'race-condition':
      return `
        <h3>Wallet</h3>
        <div class="balance-display" id="raceBalance">$100</div>
        <div class="lab-form">
          <input class="lab-input" id="raceAmt" type="number" placeholder="30" value="30">
          <button class="lab-btn" onclick="doRaceWithdraw()">Withdraw</button>
          <button class="lab-btn danger" onclick="doRaceExploit()">⚡ Race Attack (5x)</button>
          <button class="lab-btn secondary" onclick="doRaceReset()">Reset</button>
        </div>
        <div class="lab-result" id="raceResult"></div>
      `;

    default:
      return '<p>Lab type not implemented yet.</p>';
  }
}

// ─── TOGGLES ───
function toggleHint() { document.getElementById('hintBox').classList.toggle('show'); }
function toggleSolution() { document.getElementById('solutionBox').classList.toggle('show'); }

async function markSolved() {
  await fetch('/api/progress', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ labId: lab.id, solved: true })
  });
  renderLab();
}

// ─── REFLECTED XSS ───
async function doReflectedXss() {
  const val = document.getElementById('xssInput').value;
  const res = await fetch(`/api/xss-reflected?name=${encodeURIComponent(val)}`);
  const html = await res.text();
  document.getElementById('xssResult').innerHTML = html;
}

// ─── STORED XSS ───
async function loadComments() {
  const res = await fetch('/api/xss-stored');
  const comments = await res.json();
  const list = document.getElementById('commentList');
  if (list) {
    list.innerHTML = comments.map(c => `
      <li class="comment-item">
        <div class="comment-author">${c.author}</div>
        <div class="comment-text">${c.text}</div>
      </li>
    `).join('');
  }
}

async function postComment() {
  const author = document.getElementById('commentAuthor').value;
  const text = document.getElementById('commentText').value;
  await fetch('/api/xss-stored', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ author, text })
  });
  document.getElementById('commentAuthor').value = '';
  document.getElementById('commentText').value = '';
  loadComments();
}

async function clearComments() {
  await fetch('/api/xss-stored', { method: 'DELETE' });
  loadComments();
}

// ─── SQLI LOGIN ───
async function doSqliLogin() {
  const username = document.getElementById('sqliUser').value;
  const password = document.getElementById('sqliPass').value;
  const res = await fetch('/api/sqli-login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  const data = await res.json();
  const el = document.getElementById('sqliResult');
  if (data.success) {
    el.innerHTML = `<p class="success">✓ Logged in as ${data.user.username} (${data.user.role})</p><pre>Query: ${data.query}</pre>`;
  } else {
    el.innerHTML = `<p class="error">✗ ${data.message}</p><pre>Query: ${data.query}</pre>`;
  }
}

// ─── SQLI UNION ───
async function doSqliUnion() {
  const category = document.getElementById('sqliCat').value;
  const res = await fetch(`/api/sqli-union?category=${encodeURIComponent(category)}`);
  const data = await res.json();
  const el = document.getElementById('sqliUnionResult');
  let table = '';
  if (data.products && data.products.length > 0) {
    table = '<table class="products-table"><tr><th>ID</th><th>Name</th><th>Price</th><th>Description</th></tr>';
    data.products.forEach(p => {
      table += `<tr><td>${p.id}</td><td>${p.name}</td><td>${p.price}</td><td>${p.description}</td></tr>`;
    });
    table += '</table>';
  }
  el.innerHTML = `<pre style="font-size:11px;color:var(--text3)">Query: ${data.query}</pre>${table}`;
}

// ─── SQLI BLIND ───
async function doSqliBlind() {
  const id = document.getElementById('sqliBlindId').value;
  const res = await fetch(`/api/sqli-blind?id=${encodeURIComponent(id)}`);
  const data = await res.json();
  const el = document.getElementById('sqliBlindResult');
  el.innerHTML = `<p class="${data.exists ? 'success' : 'error'}">${data.message}</p>`;
}

// ─── IDOR PROFILE ───
async function loadProfile() {
  const id = document.getElementById('idorId')?.value || 2;
  const res = await fetch(`/api/idor-profile/${id}`);
  const data = await res.json();
  const el = document.getElementById('idorResult');
  if (data.error) {
    el.innerHTML = `<p class="error">${data.error}</p>`;
  } else {
    el.innerHTML = `
      <div class="profile-card">
        <div class="profile-row"><span class="profile-label">ID</span><span class="profile-value">${data.id}</span></div>
        <div class="profile-row"><span class="profile-label">Name</span><span class="profile-value">${data.name}</span></div>
        <div class="profile-row"><span class="profile-label">Email</span><span class="profile-value">${data.email}</span></div>
        <div class="profile-row"><span class="profile-label">Phone</span><span class="profile-value">${data.phone}</span></div>
        <div class="profile-row"><span class="profile-label">API Key</span><span class="profile-value sensitive">${data.apiKey}</span></div>
        <div class="profile-row"><span class="profile-label">SSN</span><span class="profile-value sensitive">${data.ssn}</span></div>
      </div>
    `;
  }
}

// ─── IDOR ADMIN ───
async function loadAdminPanel() {
  const roleCookie = document.cookie.split('role=')[1]?.split(';')[0] || 'user';
  const roleEl = document.getElementById('roleCookie');
  if (roleEl) roleEl.textContent = roleCookie;

  const res = await fetch('/api/idor-admin/users');
  const data = await res.json();
  const el = document.getElementById('idorAdminResult');
  if (data.access) {
    let table = '<table class="products-table"><tr><th>ID</th><th>Username</th><th>Email</th><th>Role</th></tr>';
    data.users.forEach(u => {
      table += `<tr><td>${u.id}</td><td>${u.username}</td><td>${u.email}</td><td>${u.role}</td></tr>`;
    });
    table += '</table>';
    el.innerHTML = `<p class="success">✓ Admin access granted!</p>${table}`;
  } else {
    el.innerHTML = `<p class="error">✗ ${data.message}</p><p class="hint">Try: document.cookie="role=admin"</p>`;
  }
}

// ─── IDOR API KEY ───
async function loadApiKey() {
  const userId = document.getElementById('idorApiId')?.value || 2;
  const res = await fetch(`/api/idor-apikey/${userId}`);
  const data = await res.json();
  const el = document.getElementById('idorApiKeyResult');
  if (data.error) {
    el.innerHTML = `<p class="error">${data.error}</p>`;
  } else {
    el.innerHTML = `
      <div class="profile-card">
        <div class="profile-row"><span class="profile-label">User ID</span><span class="profile-value">${data.userId}</span></div>
        <div class="profile-row"><span class="profile-label">API Key</span><span class="profile-value sensitive">${data.apiKey}</span></div>
        <div class="profile-row"><span class="profile-label">SSN</span><span class="profile-value sensitive">${data.ssn}</span></div>
      </div>
    `;
  }
}

// ─── CSRF EMAIL ───
async function loadCsrfProfile() {
  const res = await fetch('/api/csrf-profile');
  const data = await res.json();
  const el = document.getElementById('csrfCurrentEmail');
  if (el) el.innerHTML = `<span style="font-size:13px;color:var(--text2)">Current email: <strong style="color:var(--cyan)">${data.email}</strong></span>`;
}

async function doCsrfEmail() {
  const email = document.getElementById('csrfEmail').value;
  const res = await fetch('/api/csrf-change-email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email })
  });
  const data = await res.json();
  document.getElementById('csrfResult').innerHTML = `<p class="success">${data.message}</p>`;
  loadCsrfProfile();
}

// ─── CSRF WEAK ───
async function doCsrfWeak() {
  const to = document.getElementById('csrfTo').value;
  const amount = document.getElementById('csrfAmt').value;
  const tokenRes = await fetch('/api/csrf-weak-token');
  const tokenData = await tokenRes.json();
  const res = await fetch('/api/csrf-weak-transfer', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ to, amount, csrf_token: tokenData.csrf_token })
  });
  const data = await res.json();
  const el = document.getElementById('csrfWeakResult');
  if (data.success) {
    el.innerHTML = `<p class="success">${data.message}</p>`;
  } else {
    el.innerHTML = `<p class="error">${data.message}</p><p class="hint">Token used: ${tokenData.csrf_token} (timestamp-based)</p>`;
  }
}

// ─── BRUTE FORCE ───
function setupBruteForce() {}

async function doBruteSingle() {
  const username = document.getElementById('bruteUser').value;
  const password = document.getElementById('brutePass').value;
  const res = await fetch('/api/auth-brute', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  const data = await res.json();
  const el = document.getElementById('bruteResult');
  if (data.success) {
    el.innerHTML = `<p class="success">✓ Logged in! Token: ${data.token.substring(0,30)}...</p>`;
  } else {
    el.innerHTML = `<p class="error">✗ ${data.message}</p>`;
  }
}

async function doBruteForce() {
  const terminal = document.getElementById('bruteTerminal');
  terminal.style.display = 'block';
  terminal.innerHTML = '<div class="terminal-line">Starting brute force...</div>';
  const username = 'admin';

  for (let pin = 100; pin <= 999; pin++) {
    const res = await fetch('/api/auth-brute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password: String(pin) })
    });
    const data = await res.json();
    if (pin % 50 === 0) {
      terminal.innerHTML += `<div class="terminal-line">Trying ${pin}...</div>`;
      terminal.scrollTop = terminal.scrollHeight;
    }
    if (data.success) {
      terminal.innerHTML += `<div class="terminal-line success" style="color:var(--green)">✓ FOUND! Password = ${pin}</div>`;
      terminal.scrollTop = terminal.scrollHeight;
      document.getElementById('bruteResult').innerHTML = `<p class="success">✓ Brute forced! Admin password: ${pin}</p>`;
      return;
    }
  }
  terminal.innerHTML += `<div class="terminal-line error">Not found in range</div>`;
}

// ─── JWT ───
function setupJwt() {}

async function doJwtLogin() {
  const username = document.getElementById('jwtUser').value;
  const password = document.getElementById('jwtPass').value;
  const res = await fetch('/api/auth-jwt-login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  const data = await res.json();
  const el = document.getElementById('jwtResult');
  if (data.success) {
    document.getElementById('jwtToken').value = data.token;
    el.innerHTML = `<p class="success">✓ Token received (role: ${data.role})</p><pre style="font-size:11px;word-break:break-all">${data.token}</pre>`;
  } else {
    el.innerHTML = `<p class="error">✗ ${data.message}</p>`;
  }
}

async function doJwtVerify() {
  const token = document.getElementById('jwtToken').value;
  const res = await fetch('/api/auth-jwt-verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token })
  });
  const data = await res.json();
  const el = document.getElementById('jwtResult');
  if (data.valid) {
    el.innerHTML = `<p class="success">✓ Valid token!</p><pre>Decoded: ${JSON.stringify(data.decoded, null, 2)}</pre>${data.warning ? `<p class="error">${data.warning}</p>` : ''}`;
  } else {
    el.innerHTML = `<p class="error">✗ ${data.message}</p>`;
  }
}

function forgeJwtNone() {
  const header = btoa(JSON.stringify({ alg: 'none', typ: 'JWT' })).replace(/=/g, '');
  const payload = btoa(JSON.stringify({ id: 1, username: 'admin', role: 'admin' })).replace(/=/g, '');
  const token = `${header}.${payload}.`;
  document.getElementById('jwtToken').value = token;
  document.getElementById('jwtResult').innerHTML = `<p style="color:var(--yellow)">Forged token created. Click "Verify Token" to test it.</p>`;
}

// ─── SESSION ───
function setupSession() {}

async function doSessionLogin() {
  const username = document.getElementById('sessionUser').value;
  const password = document.getElementById('sessionPass').value;
  const res = await fetch('/api/auth-session-login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  const data = await res.json();
  const el = document.getElementById('sessionResult');
  if (data.success) {
    document.cookie = `session_id=${data.sessionId}`;
    document.getElementById('sessionCookie').textContent = `Cookie: session_id=${data.sessionId}`;
    el.innerHTML = `<p class="success">✓ Logged in! Role: ${data.role}</p>`;
  } else {
    el.innerHTML = `<p class="error">✗ Login failed</p>`;
  }
}

async function doSessionList() {
  const res = await fetch('/api/auth-session-list');
  const data = await res.json();
  const el = document.getElementById('sessionResult');
  el.innerHTML = `<p class="success">🔍 Leaked sessions!</p><pre>${JSON.stringify(data.sessions, null, 2)}</pre>`;
}

async function doSessionHijack() {
  const sessionId = document.getElementById('hijackSession').value;
  document.cookie = `session_id=${sessionId}`;
  document.getElementById('sessionCookie').textContent = `Cookie: session_id=${sessionId}`;
  const res = await fetch('/api/auth-session-profile');
  const data = await res.json();
  const el = document.getElementById('sessionResult');
  if (data.profile) {
    el.innerHTML = `<p class="success">✓ Hijacked session! ${data.profile.username} (${data.profile.role})</p>`;
  } else {
    el.innerHTML = `<p class="error">Session not found</p>`;
  }
}

// ─── SSRF ───
async function doSsrf() {
  const url = document.getElementById('ssrfUrl').value;
  const res = await fetch('/api/ssrf-fetch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url })
  });
  const data = await res.json();
  const el = document.getElementById('ssrfResult');
  if (data.error) {
    el.innerHTML = `<p class="error">Error: ${data.error}</p>`;
  } else {
    el.innerHTML = `<p class="success">Status: ${data.status}</p><pre>${data.body}</pre>`;
  }
}

async function doSsrfFiltered() {
  const url = document.getElementById('ssrfFilteredUrl').value;
  const res = await fetch('/api/ssrf-internal', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url })
  });
  const data = await res.json();
  const el = document.getElementById('ssrfFilteredResult');
  if (data.error) {
    el.innerHTML = `<p class="error">Error: ${data.error}</p>`;
  } else {
    el.innerHTML = `<p class="success">Status: ${data.status}</p><pre>${data.body}</pre>`;
  }
}

// ─── COMMAND INJECTION ───
async function doCmdi() {
  const host = document.getElementById('cmdiHost').value;
  const res = await fetch('/api/cmdi-ping', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ host })
  });
  const data = await res.json();
  document.getElementById('cmdiResult').innerHTML = `<pre>${data.output}</pre>`;
}

// ─── PATH TRAVERSAL ───
async function doPathTraversal() {
  const file = document.getElementById('pathFile').value;
  const res = await fetch(`/api/path-traversal?file=${encodeURIComponent(file)}`);
  const data = await res.json();
  const el = document.getElementById('pathResult');
  if (data.error) {
    el.innerHTML = `<p class="error">${data.error}</p>`;
  } else {
    el.innerHTML = `<p class="success">Path: ${data.path}</p><pre>${data.content}</pre>`;
  }
}

// ─── INFO DISCLOSURE ───
async function loadInfoDisclosure() {}

async function loadInfoUsers() {
  const res = await fetch('/api/info-disclosure/users');
  const data = await res.json();
  document.getElementById('infoResult').innerHTML = `<p class="success">⚠️ Leaked ${data.length} users with passwords!</p><pre>${JSON.stringify(data, null, 2)}</pre>`;
}

async function loadInfoConfig() {
  const res = await fetch('/api/info-disclosure/config');
  const data = await res.json();
  document.getElementById('infoResult').innerHTML = `<p class="success">⚠️ Leaked config including JWT secret!</p><pre>${JSON.stringify(data, null, 2)}</pre>`;
}

// ─── RACE CONDITION ───
async function loadRaceBalance() {
  const res = await fetch('/api/race-balance');
  const data = await res.json();
  const el = document.getElementById('raceBalance');
  if (el) el.textContent = `$${data.balance}`;
}

async function doRaceWithdraw() {
  const amount = parseInt(document.getElementById('raceAmt').value);
  const res = await fetch('/api/race-withdraw', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount })
  });
  const data = await res.json();
  document.getElementById('raceResult').innerHTML = `<p class="${data.success ? 'success' : 'error'}">${data.message}</p>`;
  loadRaceBalance();
}

async function doRaceExploit() {
  const amount = parseInt(document.getElementById('raceAmt').value);
  // Send 5 requests simultaneously
  const promises = [];
  for (let i = 0; i < 5; i++) {
    promises.push(fetch('/api/race-withdraw', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount })
    }).then(r => r.json()));
  }
  const results = await Promise.all(promises);
  let html = '<p style="color:var(--yellow)">⚡ Race attack sent 5 simultaneous requests!</p>';
  results.forEach((r, i) => {
    html += `<p style="font-size:12px">Request ${i+1}: ${r.success ? '✓ ' + r.message : '✗ ' + r.message}</p>`;
  });
  document.getElementById('raceResult').innerHTML = html;
  loadRaceBalance();
}

async function doRaceReset() {
  await fetch('/api/race-reset', { method: 'POST' });
  loadRaceBalance();
  document.getElementById('raceResult').innerHTML = '<p style="color:var(--cyan)">Balance reset to $100</p>';
}

// ─── INIT ───
init();
