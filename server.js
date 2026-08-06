const express = require('express');
const bodyParser = require('body-parser');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const path = require('path');
const fs = require('fs');
const db = require('./database');
const fetch = require('node-fetch');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = 'super-secret-key-123';

app.use(cookieParser());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── PROGRESS TRACKING ───
const userProgress = {};

function getProgress(req) {
  const userId = req.cookies.user_id || 'guest';
  if (!userProgress[userId]) userProgress[userId] = {};
  return userProgress[userId];
}

// ─── MAIN PAGES ───
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/lab/:id', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'lab.html'));
});

app.get('/api/progress', (req, res) => {
  res.json(getProgress(req));
});

app.post('/api/progress', (req, res) => {
  const progress = getProgress(req);
  const { labId, solved } = req.body;
  if (labId) {
    progress[labId] = { solved: solved || false, solvedAt: solved ? new Date().toISOString() : null };
  }
  res.json({ ok: true, progress });
});

// ═══════════════════════════════════════════════
//  LAB 1: XSS - Reflected (Easy)
// ═══════════════════════════════════════════════
app.get('/api/xss-reflected', (req, res) => {
  const name = req.query.name || '';
  res.send(`<!DOCTYPE html><html><head><link rel="stylesheet" href="/css/lab.css"></head><body class="lab-body"><div class="lab-result"><h3>Search Results</h3><p>Hello, ${name}! No results found.</p><p class="hint">Try injecting HTML/JS into the name parameter...</p></div></body></html>`);
});

// ═══════════════════════════════════════════════
//  LAB 2: XSS - Stored (Medium)
// ═══════════════════════════════════════════════
app.get('/api/xss-stored', (req, res) => {
  const comments = db.prepare('SELECT * FROM comments').all();
  res.json(comments);
});

app.post('/api/xss-stored', (req, res) => {
  const { author, text } = req.body;
  const id = db.nextCommentId();
  db.prepare('INSERT INTO comments VALUES (?, ?, ?)').run(id, author || 'Anonymous', text || '');
  const comments = db.prepare('SELECT * FROM comments').all();
  res.json(comments);
});

app.delete('/api/xss-stored', (req, res) => {
  db.exec('DELETE FROM comments');
  res.json({ ok: true });
});

// ═══════════════════════════════════════════════
//  LAB 3: XSS - DOM Based (Hard)
// ═══════════════════════════════════════════════
app.get('/api/xss-dom', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'labs', 'xss-dom.html'));
});

// ═══════════════════════════════════════════════
//  LAB 4: SQLi - Login Bypass (Easy)
// ═══════════════════════════════════════════════
app.post('/api/sqli-login', (req, res) => {
  const { username, password } = req.body;
  // VULNERABLE: string concatenation in SQL
  const query = `SELECT * FROM users WHERE username = '${username}' AND password = '${password}'`;
  try {
    const result = db.rawExec(query);
    if (result.type === 'select' && result.data.length > 0) {
      const user = result.data[0];
      res.json({ success: true, user: { id: user.id, username: user.username, role: user.role }, query });
    } else {
      res.json({ success: false, message: 'Invalid credentials', query });
    }
  } catch (e) {
    res.json({ success: false, message: 'SQL Error: ' + e.message, query });
  }
});

// ═══════════════════════════════════════════════
//  LAB 5: SQLi - UNION Extract (Medium)
// ═══════════════════════════════════════════════
app.get('/api/sqli-union', (req, res) => {
  const category = req.query.category || '';
  const query = `SELECT id, name, price, description FROM products WHERE category = '${category}'`;
  try {
    const result = db.rawExec(query);
    const products = result.type === 'select' ? result.data : [];
    res.json({ products, query });
  } catch (e) {
    res.json({ products: [], error: e.message, query });
  }
});

// ═══════════════════════════════════════════════
//  LAB 6: SQLi - Blind (Hard)
// ═══════════════════════════════════════════════
app.get('/api/sqli-blind', (req, res) => {
  const id = req.query.id || '1';
  const query = `SELECT * FROM users WHERE id = ${id}`;
  try {
    const result = db.rawExec(query);
    const exists = result.type === 'select' && result.data.length > 0;
    res.json({ exists, message: exists ? 'User exists' : 'User not found' });
  } catch (e) {
    res.json({ exists: false, message: 'Error' });
  }
});

// ═══════════════════════════════════════════════
//  LAB 7: IDOR - Profile Access (Easy)
// ═══════════════════════════════════════════════
app.get('/api/idor-profile/:id', (req, res) => {
  const user = db.prepare('SELECT * FROM profiles WHERE id = ?').get(Number(req.params.id));
  if (user) {
    res.json(user);
  } else {
    res.status(404).json({ error: 'Profile not found' });
  }
});

app.get('/api/idor-myid', (req, res) => {
  res.json({ myId: 2 });
});

// ═══════════════════════════════════════════════
//  LAB 8: IDOR - Admin Panel (Medium)
// ═══════════════════════════════════════════════
app.get('/api/idor-admin/users', (req, res) => {
  const role = req.cookies.role || 'user';
  if (role === 'admin') {
    const users = db.prepare('SELECT id, username, email, role FROM users').all();
    res.json({ access: true, users });
  } else {
    res.json({ access: false, message: 'Admin only' });
  }
});

// ═══════════════════════════════════════════════
//  LAB 9: IDOR - API Key (Hard)
// ═══════════════════════════════════════════════
app.get('/api/idor-apikey/:userId', (req, res) => {
  const profile = db.prepare('SELECT * FROM profiles WHERE id = ?').get(Number(req.params.userId));
  if (profile) {
    res.json({ userId: profile.id, apiKey: profile.apiKey, ssn: profile.ssn });
  } else {
    res.status(404).json({ error: 'Not found' });
  }
});

// ═══════════════════════════════════════════════
//  LAB 10: CSRF - No Token (Easy)
// ═══════════════════════════════════════════════
app.post('/api/csrf-change-email', (req, res) => {
  const userId = req.cookies.user_id || '2';
  const { email } = req.body;
  db.rawExec(`UPDATE profiles SET email = '${email}' WHERE id = ${userId}`);
  res.json({ success: true, message: 'Email updated!', newEmail: email });
});

app.get('/api/csrf-profile', (req, res) => {
  const userId = req.cookies.user_id || '2';
  const profile = db.prepare('SELECT * FROM profiles WHERE id = ?').get(Number(userId));
  res.json(profile);
});

// ═══════════════════════════════════════════════
//  LAB 11: CSRF - Weak Token (Medium)
// ═══════════════════════════════════════════════
app.post('/api/csrf-weak-transfer', (req, res) => {
  const { to, amount, csrf_token } = req.body;
  const expectedToken = Math.floor(Date.now() / 1000).toString();
  if (!csrf_token || (csrf_token !== expectedToken && csrf_token !== String(parseInt(expectedToken) - 1) && csrf_token !== String(parseInt(expectedToken) + 1))) {
    res.json({ success: false, message: 'Invalid CSRF token' });
    return;
  }
  res.json({ success: true, message: `Transferred $${amount} to ${to}` });
});

app.get('/api/csrf-weak-token', (req, res) => {
  res.json({ csrf_token: Math.floor(Date.now() / 1000).toString() });
});

// ═══════════════════════════════════════════════
//  LAB 12: Auth - Brute Force (Easy)
// ═══════════════════════════════════════════════
app.post('/api/auth-brute', (req, res) => {
  const { username, password } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE username = ? AND password = ?').get(username, password);
  if (user) {
    res.json({ success: true, token: jwt.sign({ id: user.id, role: user.role }, JWT_SECRET) });
  } else {
    res.json({ success: false, message: 'Wrong password' });
  }
});

// ═══════════════════════════════════════════════
//  LAB 13: Auth - JWT None (Medium)
// ═══════════════════════════════════════════════
app.post('/api/auth-jwt-verify', (req, res) => {
  const { token } = req.body;
  try {
    const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
    res.json({ valid: true, decoded });
  } catch (e) {
    try {
      const parts = token.split('.');
      if (parts.length >= 2) {
        const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString());
        if (header.alg === 'none' || header.alg === 'None' || header.alg === 'NONE') {
          const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
          res.json({ valid: true, decoded: payload, warning: 'JWT none algorithm accepted! You exploited the vulnerability!' });
          return;
        }
      }
    } catch (e2) {}
    res.json({ valid: false, message: 'Invalid token' });
  }
});

app.post('/api/auth-jwt-login', (req, res) => {
  const { username, password } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE username = ? AND password = ?').get(username, password);
  if (user) {
    const token = jwt.sign({ id: user.id, username: user.username, role: user.role }, JWT_SECRET);
    res.json({ success: true, token, role: user.role });
  } else {
    res.json({ success: false, message: 'Invalid credentials' });
  }
});

// ═══════════════════════════════════════════════
//  LAB 14: Auth - Session Hijack (Hard)
// ═══════════════════════════════════════════════
const sessions = {};

app.post('/api/auth-session-login', (req, res) => {
  const { username, password } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE username = ? AND password = ?').get(username, password);
  if (user) {
    const sessionId = Math.random().toString(36).substr(2, 9);
    sessions[sessionId] = { userId: user.id, username: user.username, role: user.role };
    res.cookie('session_id', sessionId, { httpOnly: false, secure: false });
    res.json({ success: true, sessionId, role: user.role });
  } else {
    res.json({ success: false });
  }
});

app.get('/api/auth-session-profile', (req, res) => {
  const sessionId = req.cookies.session_id || req.query.session_id;
  if (sessionId && sessions[sessionId]) {
    res.json({ profile: sessions[sessionId] });
  } else {
    res.json({ profile: null, hint: 'Sessions are stored in predictable cookies...' });
  }
});

app.get('/api/auth-session-list', (req, res) => {
  res.json({ sessions });
});

// ═══════════════════════════════════════════════
//  LAB 15: SSRF - URL Fetch (Easy)
// ═══════════════════════════════════════════════
app.post('/api/ssrf-fetch', async (req, res) => {
  const { url } = req.body;
  try {
    const response = await fetch(url, { timeout: 3000 });
    const text = await response.text();
    res.json({ status: response.status, body: text.substring(0, 2000) });
  } catch (e) {
    res.json({ error: e.message });
  }
});

// ═══════════════════════════════════════════════
//  LAB 16: SSRF - Internal Service (Medium)
// ═══════════════════════════════════════════════
app.post('/api/ssrf-internal', async (req, res) => {
  const { url } = req.body;
  if (url && (url.includes('google') || url.includes('facebook'))) {
    res.json({ error: 'Blocked domain' });
    return;
  }
  try {
    const response = await fetch(url, { timeout: 3000 });
    const text = await response.text();
    res.json({ status: response.status, body: text.substring(0, 2000) });
  } catch (e) {
    res.json({ error: e.message });
  }
});

app.get('/internal/admin-secrets', (req, res) => {
  res.json({ secrets: ['DB_PASSWORD=admin123', 'AWS_KEY=AKIAIOSFODNN7EXAMPLE', 'SSH_PRIVATE_KEY=-----BEGIN RSA...'], flag: 'SSRF_INTERNAL_FLAG{y0u_f0und_m3}' });
});

// ═══════════════════════════════════════════════
//  LAB 17: Command Injection (Easy)
// ═══════════════════════════════════════════════
app.post('/api/cmdi-ping', (req, res) => {
  const { host } = req.body;
  const { execSync } = require('child_process');
  try {
    const output = execSync(`ping -c 1 -W 1 ${host} 2>&1`, { timeout: 3000 }).toString();
    res.json({ output });
  } catch (e) {
    res.json({ output: (e.stdout && e.stdout.toString()) || e.message });
  }
});

// ═══════════════════════════════════════════════
//  LAB 18: Path Traversal (Medium)
// ═══════════════════════════════════════════════
app.get('/api/path-traversal', (req, res) => {
  const file = req.query.file || 'readme.txt';
  const filePath = path.join(__dirname, 'public', 'files', file);
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    res.json({ content, path: filePath });
  } catch (e) {
    res.json({ error: 'File not found' });
  }
});

// ═══════════════════════════════════════════════
//  LAB 19: Information Disclosure (Easy)
// ═══════════════════════════════════════════════
app.get('/api/info-disclosure/users', (req, res) => {
  const users = db.prepare('SELECT * FROM users').all();
  res.json(users);
});

app.get('/api/info-disclosure/config', (req, res) => {
  res.json({
    db_path: './data/vuln.db',
    jwt_secret: JWT_SECRET,
    admin_email: 'admin@buglearner.local',
    debug: true,
    api_version: '1.0.0'
  });
});

// ═══════════════════════════════════════════════
//  LAB 20: Race Condition (Hard)
// ═══════════════════════════════════════════════
let walletBalance = 100;

app.get('/api/race-balance', (req, res) => {
  res.json({ balance: walletBalance });
});

app.post('/api/race-withdraw', (req, res) => {
  const { amount } = req.body;
  const amt = Number(amount);
  if (walletBalance >= amt && amt > 0) {
    // VULNERABLE: TOCTOU - check and update aren't atomic
    const currentBalance = walletBalance;
    // Delay makes race condition reliably exploitable
    setTimeout(() => {
      walletBalance = currentBalance - amt;
    }, 100);
    res.json({ success: true, message: `Withdrew $${amt}`, balance: walletBalance - amt });
  } else {
    res.json({ success: false, message: 'Insufficient balance' });
  }
});

app.post('/api/race-reset', (req, res) => {
  walletBalance = 100;
  res.json({ balance: walletBalance });
});

// ─── RESET DB ───
app.post('/api/reset-db', (req, res) => {
  db.reset();
  res.json({ ok: true });
});

// ─── LAB DEFINITIONS API ───
app.get('/api/labs', (req, res) => {
  res.json([
    {
      id: 'xss-reflected',
      title: 'Reflected XSS',
      category: 'XSS',
      difficulty: 'easy',
      description: 'Find and exploit a reflected XSS in the search parameter.',
      hint: 'Try entering: <script>alert(1)</script>',
      solution: 'Inject &lt;script&gt;alert(document.cookie)&lt;/script&gt; into the name parameter',
      endpoint: '/api/xss-reflected?name=',
      type: 'html'
    },
    {
      id: 'xss-stored',
      title: 'Stored XSS',
      category: 'XSS',
      difficulty: 'medium',
      description: 'Post a malicious comment that executes for everyone who views it.',
      hint: 'Put an XSS payload in the comment text field',
      solution: 'Post a comment with &lt;script&gt;alert(document.cookie)&lt;/script&gt; as text',
      endpoint: '/api/xss-stored',
      type: 'stored-xss'
    },
    {
      id: 'xss-dom',
      title: 'DOM-Based XSS',
      category: 'XSS',
      difficulty: 'hard',
      description: 'Exploit client-side JS that reads from the URL hash fragment.',
      hint: 'The page uses innerHTML with location.hash',
      solution: 'Visit the page with #&lt;img src=x onerror=alert(document.cookie)&gt; in the URL',
      endpoint: '/api/xss-dom',
      type: 'dom-xss'
    },
    {
      id: 'sqli-login',
      title: 'SQLi Login Bypass',
      category: 'SQL Injection',
      difficulty: 'easy',
      description: 'Bypass login without knowing any password using SQL injection.',
      hint: 'Try: admin\' --  in the username field',
      solution: 'Username: admin\' --  | Password: anything',
      endpoint: '/api/sqli-login',
      type: 'sqli-login'
    },
    {
      id: 'sqli-union',
      title: 'SQLi UNION Extract',
      category: 'SQL Injection',
      difficulty: 'medium',
      description: 'Use UNION SELECT to extract user data from another table.',
      hint: 'The query is: SELECT id,name,price,description FROM products WHERE category=\'...\'',
      solution: 'Category: \' UNION SELECT id,username,password,email FROM users--',
      endpoint: '/api/sqli-union?category=',
      type: 'sqli-union'
    },
    {
      id: 'sqli-blind',
      title: 'Blind SQLi',
      category: 'SQL Injection',
      difficulty: 'hard',
      description: 'The app only says "exists" or "not found". Extract data character by character.',
      hint: 'Try different ID values and observe true/false responses',
      solution: 'Use boolean conditions like: 1 AND 1=1 vs 1 AND 1=2',
      endpoint: '/api/sqli-blind?id=',
      type: 'sqli-blind'
    },
    {
      id: 'idor-profile',
      title: 'IDOR Profile Access',
      category: 'IDOR',
      difficulty: 'easy',
      description: 'You\'re user #2. Access user #1\'s profile by changing the ID.',
      hint: 'Change the user ID in the input from 2 to 1',
      solution: 'Set user ID to 1 to access admin\'s profile with SSN and API key',
      endpoint: '/api/idor-profile/',
      type: 'idor-profile'
    },
    {
      id: 'idor-admin',
      title: 'IDOR Admin Panel',
      category: 'IDOR',
      difficulty: 'medium',
      description: 'Access the admin user list by manipulating your role cookie.',
      hint: 'Open browser console: document.cookie="role=admin"',
      solution: 'Set cookie: role=admin, then load the admin panel',
      endpoint: '/api/idor-admin/users',
      type: 'idor-admin'
    },
    {
      id: 'idor-apikey',
      title: 'IDOR API Key Leak',
      category: 'IDOR',
      difficulty: 'hard',
      description: 'Find other users\' API keys and SSNs by iterating user IDs.',
      hint: 'Try different user IDs: 1, 2, 3, 4...',
      solution: 'Loop through /api/idor-apikey/1 through 4 to find sensitive data',
      endpoint: '/api/idor-apikey/',
      type: 'idor-apikey'
    },
    {
      id: 'csrf-email',
      title: 'CSRF Email Change',
      category: 'CSRF',
      difficulty: 'easy',
      description: 'Change a user\'s email with a CSRF attack - no token needed!',
      hint: 'No CSRF token is validated on the email change endpoint',
      solution: 'Submit a POST to /api/csrf-change-email with a new email - no token needed',
      endpoint: '/api/csrf-change-email',
      type: 'csrf-email'
    },
    {
      id: 'csrf-weak',
      title: 'CSRF Weak Token',
      category: 'CSRF',
      difficulty: 'medium',
      description: 'The CSRF token is predictable (timestamp). Forge a valid request.',
      hint: 'The token is Math.floor(Date.now()/1000) - a Unix timestamp',
      solution: 'Predict the timestamp token and include it in your forged request',
      endpoint: '/api/csrf-weak-transfer',
      type: 'csrf-weak'
    },
    {
      id: 'auth-brute',
      title: 'Brute Force Login',
      category: 'Authentication',
      difficulty: 'easy',
      description: 'No rate limiting! Brute force the admin PIN (3-digit number, 100-999).',
      hint: 'Loop from 100 to 999 sending login requests to /api/auth-brute',
      solution: 'Use the ⚡ button to auto-brute-force, or write your own script',
      endpoint: '/api/auth-brute',
      type: 'auth-brute'
    },
    {
      id: 'auth-jwt',
      title: 'JWT None Algorithm',
      category: 'Authentication',
      difficulty: 'medium',
      description: 'Forge a JWT token with alg:none to become admin.',
      hint: 'Create a JWT with header {"alg":"none"}, payload {"role":"admin"}, empty signature',
      solution: 'Use the Forge button to create a none-algorithm token, then verify it',
      endpoint: '/api/auth-jwt-verify',
      type: 'auth-jwt'
    },
    {
      id: 'auth-session',
      title: 'Session Hijacking',
      category: 'Authentication',
      difficulty: 'hard',
      description: 'Find and use another user\'s session. There\'s a debug endpoint leaking sessions.',
      hint: 'Check /api/auth-session-list for active sessions',
      solution: 'Hit List All Sessions, grab another session_id, paste it to hijack',
      endpoint: '/api/auth-session-profile',
      type: 'auth-session'
    },
    {
      id: 'ssrf-fetch',
      title: 'SSRF Basic',
      category: 'SSRF',
      difficulty: 'easy',
      description: 'The app fetches any URL you give it. Read the internal admin endpoint.',
      hint: 'Try: http://localhost:3000/internal/admin-secrets',
      solution: 'POST url=http://localhost:3000/internal/admin-secrets',
      endpoint: '/api/ssrf-fetch',
      type: 'ssrf-fetch'
    },
    {
      id: 'ssrf-internal',
      title: 'SSRF Filter Bypass',
      category: 'SSRF',
      difficulty: 'medium',
      description: 'Domain blacklist only blocks obvious external domains. Bypass it.',
      hint: 'Use 127.0.0.1 instead of localhost, or 0.0.0.0',
      solution: 'http://127.0.0.1:3000/internal/admin-secrets bypasses the filter',
      endpoint: '/api/ssrf-internal',
      type: 'ssrf-internal'
    },
    {
      id: 'cmdi-ping',
      title: 'Command Injection',
      category: 'Command Injection',
      difficulty: 'easy',
      description: 'The ping command doesn\'t sanitize input. Run extra OS commands.',
      hint: 'Try: 127.0.0.1; ls or 127.0.0.1 && whoami',
      solution: 'Host: 127.0.0.1; ls -la or 127.0.0.1 && cat /etc/passwd',
      endpoint: '/api/cmdi-ping',
      type: 'cmdi'
    },
    {
      id: 'path-traversal',
      title: 'Path Traversal',
      category: 'Path Traversal',
      difficulty: 'medium',
      description: 'Read files outside the intended directory using ../ sequences.',
      hint: 'Try: ../../../etc/passwd or ../../../../etc/passwd',
      solution: 'file=../../../etc/passwd to read system files',
      endpoint: '/api/path-traversal?file=',
      type: 'path-traversal'
    },
    {
      id: 'info-disclosure',
      title: 'Info Disclosure',
      category: 'Info Disclosure',
      difficulty: 'easy',
      description: 'The API returns too much data. Find leaked passwords and secrets.',
      hint: 'Call /api/info-disclosure/users and /api/info-disclosure/config',
      solution: 'Both endpoints leak sensitive data - passwords and JWT secret',
      endpoint: '/api/info-disclosure',
      type: 'info-disclosure'
    },
    {
      id: 'race-condition',
      title: 'Race Condition',
      category: 'Race Condition',
      difficulty: 'hard',
      description: 'Withdraw more than your balance by sending concurrent requests.',
      hint: 'Send 5+ withdrawal requests at the exact same time',
      solution: 'Use the ⚡ Race Attack button to send simultaneous withdrawals',
      endpoint: '/api/race-withdraw',
      type: 'race-condition'
    }
  ]);
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`
  ╔══════════════════════════════════════╗
  ║   🐛 BugLearner - Vulnerable Lab     ║
  ║   Running on http://localhost:${PORT}    ║
  ║                                      ║
  ║   20 labs | 7 categories             ║
  ║   Easy → Medium → Hard               ║
  ╚══════════════════════════════════════╝
  `);
});
