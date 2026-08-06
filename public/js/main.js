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

  document.getElementById('easySection').classList.toggle('hidden', easy.length === 0);
  document.getElementById('mediumSection').classList.toggle('hidden', medium.length === 0);
  document.getElementById('hardSection').classList.toggle('hidden', hard.length === 0);
}

function renderCard(lab) {
  const solved = progress[lab.id]?.solved;
  return `
    <div class="lab-card ${solved ? 'solved' : ''}" onclick="openLab('${lab.id}')">
      <div class="lab-card-top">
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
  document.getElementById('progressBadge').textContent = `${solved}/${labs.length} Solved`;
}

function setupFilters() {
  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentFilter = btn.dataset.filter;
      renderLabs();
    });
  });
}

init();
