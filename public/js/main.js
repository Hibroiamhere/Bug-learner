let labs = [];
let progress = {};
let currentFilter = 'all';

async function init() {
  const [labsRes, progressRes] = await Promise.all([
    fetch('/api/labs'),
    fetch('/api/progress')
  ]);
  labs = await labsRes.json();
  progress = await progressRes.json();
  renderLabs();
  updateProgressBadge();
  setupFilters();
}

function getCategoryClass(cat) {
  const map = {
    'XSS': 'cat-xss',
    'SQL Injection': 'cat-sqli',
    'IDOR': 'cat-idor',
    'CSRF': 'cat-csrf',
    'Authentication': 'cat-auth',
    'SSRF': 'cat-ssrf',
    'Command Injection': 'cat-cmdi',
    'Path Traversal': 'cat-path',
    'Info Disclosure': 'cat-info',
    'Race Condition': 'cat-race'
  };
  return map[cat] || 'cat-xss';
}

function renderLabs() {
  const easy = labs.filter(l => l.difficulty === 'easy' && (currentFilter === 'all' || l.category === currentFilter));
  const medium = labs.filter(l => l.difficulty === 'medium' && (currentFilter === 'all' || l.category === currentFilter));
  const hard = labs.filter(l => l.difficulty === 'hard' && (currentFilter === 'all' || l.category === currentFilter));

  document.getElementById('easyGrid').innerHTML = easy.map(renderCard).join('');
  document.getElementById('mediumGrid').innerHTML = medium.map(renderCard).join('');
  document.getElementById('hardGrid').innerHTML = hard.map(renderCard).join('');

  // Update counts
  document.getElementById('easyCount').textContent = `${easy.length} lab${easy.length !== 1 ? 's' : ''}`;
  document.getElementById('mediumCount').textContent = `${medium.length} lab${medium.length !== 1 ? 's' : ''}`;
  document.getElementById('hardCount').textContent = `${hard.length} lab${hard.length !== 1 ? 's' : ''}`;

  // Show/hide sections
  document.getElementById('easyGroup').classList.toggle('active', easy.length > 0);
  document.getElementById('mediumGroup').classList.toggle('active', medium.length > 0);
  document.getElementById('hardGroup').classList.toggle('active', hard.length > 0);
}

function renderCard(lab) {
  const solved = progress[lab.id]?.solved;
  return `
    <div class="lab-card ${solved ? 'solved' : ''}" onclick="openLab('${lab.id}')">
      <div class="lab-card-header">
        <span class="lab-category ${getCategoryClass(lab.category)}">${lab.category}</span>
        <span class="diff-badge diff-${lab.difficulty}">${lab.difficulty}</span>
      </div>
      <div class="lab-title">${lab.title}</div>
      <div class="lab-desc">${lab.description}</div>
    </div>
  `;
}

function openLab(id) {
  window.location.href = `/lab/${id}`;
}

function updateProgressBadge() {
  const solved = Object.values(progress).filter(p => p.solved).length;
  document.getElementById('progressCount').textContent = solved;
  document.getElementById('progressPill').setAttribute('data-count', `${solved}/${labs.length}`);
  
  // Update hunter rank based on progress
  updateHunterRank(solved);
}

function updateHunterRank(solved) {
  const ranks = [
    { threshold: 0, name: 'Novice Hunter', icon: '🎯' },
    { threshold: 5, name: 'Apprentice', icon: '🔍' },
    { threshold: 10, name: 'Bug Hunter', icon: '🐛' },
    { threshold: 15, name: 'Security Researcher', icon: '🛡️' },
    { threshold: 20, name: 'Elite Hacker', icon: '💀' }
  ];
  
  let currentRank = ranks[0];
  for (const rank of ranks) {
    if (solved >= rank.threshold) {
      currentRank = rank;
    }
  }
  
  document.getElementById('hunterRank').innerHTML = `
    <span class="rank-icon">${currentRank.icon}</span>
    <span class="rank-label">${currentRank.name}</span>
  `;
}

function setupFilters() {
  document.querySelectorAll('.filter-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-tab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentFilter = btn.dataset.filter;
      renderLabs();
    });
  });
}

// Tool modal functions
function openTool(toolName) {
  const modal = document.getElementById('toolModal');
  const title = document.getElementById('toolTitle');
  const body = document.getElementById('toolBody');
  
  const tools = {
    'subdomain': {
      title: 'Subdomain Enumeration',
      content: `
        <div class="tool-interface">
          <p style="color: var(--text-secondary); margin-bottom: 16px;">Simulate subdomain discovery like Sublist3r or Amass. Enter a domain to enumerate:</p>
          <div class="tool-input-group">
            <input type="text" id="subdomainInput" class="tool-input" placeholder="example.com" value="vulncorp.io">
            <button class="btn-primary" onclick="runSubdomainEnum()">Scan</button>
          </div>
          <div class="tool-output" id="subdomainOutput" style="display: none;">
            <div class="terminal-output"></div>
          </div>
        </div>
      `
    },
    'gobuster': {
      title: 'Directory Buster',
      content: `
        <div class="tool-interface">
          <p style="color: var(--text-secondary); margin-bottom: 16px;">Discover hidden directories and files like Gobuster or Dirb:</p>
          <div class="tool-input-group">
            <input type="text" id="gobusterUrl" class="tool-input" placeholder="https://example.com" value="http://localhost:3000">
            <button class="btn-primary" onclick="runGobuster()">Start Scan</button>
          </div>
          <div class="tool-output" id="gobusterOutput" style="display: none;">
            <div class="terminal-output"></div>
          </div>
        </div>
      `
    },
    'nikto': {
      title: 'Vulnerability Scanner',
      content: `
        <div class="tool-interface">
          <p style="color: var(--text-secondary); margin-bottom: 16px;">Automated vulnerability scanning like Nikto or Nessus:</p>
          <div class="tool-input-group">
            <input type="text" id="niktoUrl" class="tool-input" placeholder="https://example.com" value="http://localhost:3000">
            <button class="btn-primary" onclick="runNikto()">Scan Target</button>
          </div>
          <div class="tool-output" id="niktoOutput" style="display: none;">
            <div class="terminal-output"></div>
          </div>
        </div>
      `
    },
    'burp': {
      title: 'Request Interceptor',
      content: `
        <div class="tool-interface">
          <p style="color: var(--text-secondary); margin-bottom: 16px;">Capture and modify HTTP requests like Burp Suite:</p>
          <div class="request-editor">
            <textarea id="burpRequest" class="request-textarea" spellcheck="false">GET /api/info-disclosure/users HTTP/1.1
Host: localhost:3000
User-Agent: Mozilla/5.0
Accept: application/json
Cookie: session_id=abc123</textarea>
          </div>
          <button class="btn-primary" onclick="sendBurpRequest()">Send Request</button>
          <div class="tool-output" id="burpOutput" style="display: none; margin-top: 16px;">
            <div class="response-textarea"></div>
          </div>
        </div>
      `
    }
  };
  
  const tool = tools[toolName];
  title.textContent = tool.title;
  body.innerHTML = tool.content;
  modal.classList.add('active');
}

function closeTool() {
  document.getElementById('toolModal').classList.remove('active');
}

// Tool simulations
async function runSubdomainEnum() {
  const output = document.getElementById('subdomainOutput');
  const terminal = output.querySelector('.terminal-output');
  output.style.display = 'block';
  
  const subdomains = ['www', 'api', 'admin', 'dev', 'staging', 'mail', 'cdn', 'test'];
  terminal.innerHTML = '<div class="terminal-line">[*] Starting subdomain enumeration...</div>';
  
  for (let i = 0; i < subdomains.length; i++) {
    await sleep(300);
    terminal.innerHTML += `<div class="terminal-line success">[+] Found: ${subdomains[i]}.vulncorp.io</div>`;
  }
  
  terminal.innerHTML += '<div class="terminal-line">[*] Enumeration complete. 8 subdomains found.</div>';
}

async function runGobuster() {
  const output = document.getElementById('gobusterOutput');
  const terminal = output.querySelector('.terminal-output');
  output.style.display = 'block';
  
  const paths = ['/admin', '/api', '/login', '/dashboard', '/config', '/backup', '/.git', '/robots.txt'];
  terminal.innerHTML = '<div class="terminal-line">[*] Starting directory brute-force...</div>';
  
  for (let i = 0; i < paths.length; i++) {
    await sleep(400);
    const status = Math.random() > 0.3 ? '200' : (Math.random() > 0.5 ? '301' : '403');
    terminal.innerHTML += `<div class="terminal-line">Found: ${paths[i]} (Status: ${status})</div>`;
  }
  
  terminal.innerHTML += '<div class="terminal-line">[*] Scan complete.</div>';
}

async function runNikto() {
  const output = document.getElementById('niktoOutput');
  const terminal = output.querySelector('.terminal-output');
  output.style.display = 'block';
  
  const vulns = [
    'Server leaks version information via "Server" header',
    'Missing X-Frame-Options header',
    'Missing X-Content-Type-Options header',
    'Cookie without HttpOnly flag',
    'Potential directory traversal found',
    'Sensitive file exposed: /backup.sql'
  ];
  
  terminal.innerHTML = '<div class="terminal-line">[*] Starting vulnerability scan...</div>';
  
  for (let i = 0; i < vulns.length; i++) {
    await sleep(500);
    terminal.innerHTML += `<div class="terminal-line warning">[!] ${vulns[i]}</div>`;
  }
  
  terminal.innerHTML += '<div class="terminal-line">[*] Scan complete. 6 issues found.</div>';
}

async function sendBurpRequest() {
  const request = document.getElementById('burpRequest').value;
  const output = document.getElementById('burpOutput');
  const responseDiv = output.querySelector('.response-textarea');
  output.style.display = 'block';
  
  // Extract path from request
  const match = request.match(/GET\s+([^\s]+)/);
  const path = match ? match[1] : '/';
  
  try {
    const response = await fetch(path);
    const data = await response.text();
    responseDiv.innerHTML = `<pre style="font-size: 12px; color: var(--success);">HTTP/1.1 ${response.status} OK\nContent-Type: application/json\n\n${data.substring(0, 500)}</pre>`;
  } catch (e) {
    responseDiv.innerHTML = `<pre style="font-size: 12px; color: var(--danger);">Error: ${e.message}</pre>`;
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Close modal on outside click
document.addEventListener('click', (e) => {
  const modal = document.getElementById('toolModal');
  if (e.target === modal) {
    closeTool();
  }
});

// Initialize on load
init();
