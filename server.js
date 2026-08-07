/*
 * AuroraDrive CTF Lab
 * -------------------
 * A deliberately vulnerable, self-hosted electric-vehicle company simulation.
 * Run it only on a machine/network you control. See README.md before exposing
 * port 3000 to another VM.
 */

const crypto = require('crypto');
const express = require('express');
const cookieParser = require('cookie-parser');
const fs = require('fs');
const http = require('http');
const net = require('net');
const jwt = require('jsonwebtoken');
const path = require('path');
const { exec } = require('child_process');
const db = require('./database');

const PORT = Number(process.env.PORT || 3000);
const INTERNAL_PORT = Number(process.env.INTERNAL_PORT || 3001);
const LAB_DOMAIN = process.env.LAB_DOMAIN || 'auroradrive.test';
const JWT_SECRET = process.env.JWT_SECRET || 'aurora-lab-signing-key-not-for-production';
const ENABLE_UNSAFE_OS_COMMANDS = process.env.ENABLE_UNSAFE_OS_COMMANDS === 'true';
const ENABLE_UNSAFE_FILE_READ = process.env.ENABLE_UNSAFE_FILE_READ === 'true';
const APP_ROOT = __dirname;
const DOCUMENT_ROOT = path.join(APP_ROOT, 'lab-data', 'owner-documents');

const sessions = new Map();
const ctfProgress = new Map();

const hosts = {
  [LAB_DOMAIN]: { label: 'AuroraDrive public site', portal: 'public' },
  [`www.${LAB_DOMAIN}`]: { label: 'AuroraDrive public site', portal: 'public' },
  [`account.${LAB_DOMAIN}`]: { label: 'Owner account portal', portal: 'account' },
  [`shop.${LAB_DOMAIN}`]: { label: 'Vehicle reservations', portal: 'shop' },
  [`support.${LAB_DOMAIN}`]: { label: 'Owner support desk', portal: 'support' },
  [`charging.${LAB_DOMAIN}`]: { label: 'Aurora charging network', portal: 'charging' },
  [`api.${LAB_DOMAIN}`]: { label: 'Public API gateway', portal: 'api' },
  [`partners.${LAB_DOMAIN}`]: { label: 'Partner integration hub', portal: 'partners' },
  [`dev.${LAB_DOMAIN}`]: { label: 'Developer preview', portal: 'dev' },
  [`staging.${LAB_DOMAIN}`]: { label: 'Release candidate', portal: 'staging' },
  [`admin.${LAB_DOMAIN}`]: { label: 'Restricted administration host', portal: 'admin' }
};

const flags = {
  'recon-surface': 'AURORA{surface_map_complete}',
  'sqli-login': 'AURORA{auth_boundary_bypassed}',
  'sqli-union': 'AURORA{catalog_union_extracted}',
  'idor-invoice': 'AURORA{object_level_auth_missing}',
  'api-key-idor': 'AURORA{partner_key_exposed}',
  'stored-xss': 'AURORA{support_queue_xss}',
  'dom-xss': 'AURORA{configurator_dom_sink}',
  'csrf-preferences': 'AURORA{cross_site_preference_change}',
  'weak-reset': 'AURORA{predictable_reset_window}',
  'jwt-none': 'AURORA{jwt_policy_bypassed}',
  'session-leak': 'AURORA{staging_session_reused}',
  'ssrf-metadata': 'AURORA{metadata_service_reached}',
  'ssrf-filter': 'AURORA{blacklist_not_validation}',
  'command-injection': 'AURORA{diagnostic_shell_escape}',
  'path-traversal': 'AURORA{document_root_escaped}',
  'info-disclosure': 'AURORA{release_diagnostics_leaked}',
  'race-condition': 'AURORA{wallet_toctou_won}',
  'mass-assignment': 'AURORA{role_changed_by_payload}',
  'open-redirect': 'AURORA{redirect_target_unchecked}',
  'cors-api': 'AURORA{partner_api_cross_origin}'
};

const challenges = [
  {
    id: 'recon-surface', number: 1, category: 'Reconnaissance', difficulty: 'easy',
    title: 'Map the digital footprint', host: `www.${LAB_DOMAIN}`, entry: '/robots.txt',
    summary: 'Use passive and content discovery to find a release artifact that should not be public.',
    guide: ['Resolve the public site and enumerate common web files.', 'Review robots.txt, sitemap.xml, JavaScript assets, and response headers.', 'Follow the legacy release clue and record the flag.'],
    flag: flags['recon-surface']
  },
  {
    id: 'sqli-login', number: 2, category: 'SQL injection', difficulty: 'easy',
    title: 'Owner portal authentication bypass', host: `account.${LAB_DOMAIN}`, entry: '/login',
    summary: 'The login endpoint builds its account lookup dynamically.',
    guide: ['Intercept an owner-portal login request.', 'Test authentication fields for server-side SQL behaviour.', 'Obtain an executive session and find the account flag.'],
    flag: flags['sqli-login']
  },
  {
    id: 'sqli-union', number: 3, category: 'SQL injection', difficulty: 'medium',
    title: 'Vehicle catalogue extraction', host: `shop.${LAB_DOMAIN}`, entry: '/api/public/vehicles/search?trim=Long%20Range',
    summary: 'A catalogue filter reveals more than vehicle inventory.',
    guide: ['Identify the filter parameter and determine the result shape.', 'Use only this local lab to test union-based extraction.', 'Locate the migration secret in the lab database.'],
    flag: flags['sqli-union']
  },
  {
    id: 'idor-invoice', number: 4, category: 'Broken access control', difficulty: 'easy',
    title: 'Cross-account invoice access', host: `account.${LAB_DOMAIN}`, entry: '/account',
    summary: 'Invoice references are predictable and ownership is not verified.',
    guide: ['Sign in as the provided demo owner or create a low-privilege session.', 'Inspect the invoice request in your proxy.', 'Change only the object identifier and compare authorization behaviour.'],
    flag: flags['idor-invoice']
  },
  {
    id: 'api-key-idor', number: 5, category: 'API exposure', difficulty: 'medium',
    title: 'Partner key enumeration', host: `partners.${LAB_DOMAIN}`, entry: '/api/partners/v1/owner-keys/2',
    summary: 'A partner API exposes account-bound credentials through an object reference.',
    guide: ['Map the partner API from the public JavaScript bundle.', 'Check whether account identifiers are authorized server-side.', 'Find the executive integration record.'],
    flag: flags['api-key-idor']
  },
  {
    id: 'stored-xss', number: 6, category: 'Cross-site scripting', difficulty: 'medium',
    title: 'Support queue message rendering', host: `support.${LAB_DOMAIN}`, entry: '/support',
    summary: 'Owner messages are rendered in an agent-style queue without output encoding.',
    guide: ['Create a harmless proof-of-execution in your own lab browser.', 'Reload the support queue as a separate viewer.', 'Use the simulated agent context to recover the flag.'],
    flag: flags['stored-xss']
  },
  {
    id: 'dom-xss', number: 7, category: 'Cross-site scripting', difficulty: 'hard',
    title: 'Configurator share-link sink', host: `www.${LAB_DOMAIN}`, entry: '/configurator',
    summary: 'The vehicle configurator trusts the URL fragment used in shared designs.',
    guide: ['Trace data from the URL fragment to the page sink.', 'Build a harmless local proof rather than targeting anyone else.', 'Read the configured lab flag from the configurator context.'],
    flag: flags['dom-xss']
  },
  {
    id: 'csrf-preferences', number: 8, category: 'CSRF', difficulty: 'easy',
    title: 'Owner communication preference', host: `account.${LAB_DOMAIN}`, entry: '/api/account/preferences',
    summary: 'A state-changing endpoint lacks origin and anti-CSRF validation.',
    guide: ['Observe a legitimate preference update.', 'Create a local proof page in your own environment.', 'Confirm that the server accepts the forged state change.'],
    flag: flags['csrf-preferences']
  },
  {
    id: 'weak-reset', number: 9, category: 'Authentication', difficulty: 'medium',
    title: 'Predictable recovery window', host: `account.${LAB_DOMAIN}`, entry: '/api/auth/reset/verify',
    summary: 'Password recovery uses a time-derived verification value.',
    guide: ['Study the recovery flow and its response timing.', 'Determine whether the token has enough entropy.', 'Use the training target only to demonstrate account recovery impact.'],
    flag: flags['weak-reset']
  },
  {
    id: 'jwt-none', number: 10, category: 'Authentication', difficulty: 'medium',
    title: 'Token algorithm confusion', host: `api.${LAB_DOMAIN}`, entry: '/api/auth/token/verify',
    summary: 'A compatibility fallback trusts an unsigned token algorithm.',
    guide: ['Obtain or inspect a normal token format.', 'Review accepted algorithms through controlled testing.', 'Use an admin claim only against this local lab.'],
    flag: flags['jwt-none']
  },
  {
    id: 'session-leak', number: 11, category: 'Session management', difficulty: 'hard',
    title: 'Staging session reuse', host: `dev.${LAB_DOMAIN}`, entry: '/api/debug/session-snapshot',
    summary: 'A preview host exposes active session metadata.',
    guide: ['Find the non-production host during vhost reconnaissance.', 'Locate the debug artefact without attacking third-party services.', 'Reuse the exposed session in the local account portal.'],
    flag: flags['session-leak']
  },
  {
    id: 'ssrf-metadata', number: 12, category: 'SSRF', difficulty: 'easy',
    title: 'Webhook preview fetcher', host: `api.${LAB_DOMAIN}`, entry: '/api/integrations/webhook-preview',
    summary: 'The backend retrieves a URL supplied by the client.',
    guide: ['Identify which service, not your browser, makes the request.', 'Use the internal localhost metadata service supplied by the lab.', 'Do not point this feature at systems you do not own.'],
    flag: flags['ssrf-metadata']
  },
  {
    id: 'ssrf-filter', number: 13, category: 'SSRF', difficulty: 'medium',
    title: 'Catalogue import blacklist', host: `api.${LAB_DOMAIN}`, entry: '/api/integrations/catalog-preview',
    summary: 'A string blacklist attempts to block local network destinations.',
    guide: ['Compare parser-normalized hosts with raw input filtering.', 'Use local loopback representations only.', 'Reach the second internal metadata path.'],
    flag: flags['ssrf-filter']
  },
  {
    id: 'command-injection', number: 14, category: 'Command injection', difficulty: 'medium',
    title: 'Remote diagnostic utility', host: `support.${LAB_DOMAIN}`, entry: '/api/diagnostics/ping',
    summary: 'A vehicle diagnostic host is interpolated into a shell command.',
    guide: ['Intercept the diagnostic request.', 'Confirm unsafe command construction using the safe simulator first.', 'Run this only inside the provided lab container if enabling unsafe mode.'],
    flag: flags['command-injection']
  },
  {
    id: 'path-traversal', number: 15, category: 'Path traversal', difficulty: 'medium',
    title: 'Owner document viewer', host: `dev.${LAB_DOMAIN}`, entry: '/api/documents/download?file=welcome.txt',
    summary: 'A download path is joined with user input without a document-root check.',
    guide: ['Inspect the file parameter in the document viewer.', 'Test traversal only against AuroraDrive Lab files.', 'Escape to the bundled operations note and retrieve its flag.'],
    flag: flags['path-traversal']
  },
  {
    id: 'info-disclosure', number: 16, category: 'Information disclosure', difficulty: 'easy',
    title: 'Release diagnostics exposure', host: `dev.${LAB_DOMAIN}`, entry: '/api/build/diagnostics',
    summary: 'A verbose deployment endpoint is left enabled in a preview build.',
    guide: ['Enumerate developer-oriented endpoints after finding the dev host.', 'Review response metadata and configuration values.', 'Capture the exposed release flag.'],
    flag: flags['info-disclosure']
  },
  {
    id: 'race-condition', number: 17, category: 'Race condition', difficulty: 'hard',
    title: 'Referral credit withdrawal', host: `account.${LAB_DOMAIN}`, entry: '/api/wallet/withdraw',
    summary: 'The balance check and ledger update occur in different time windows.',
    guide: ['Observe one normal withdrawal.', 'Use a local concurrency tool or repeater group.', 'Compare success responses, ledger state, and final balance.'],
    flag: flags['race-condition']
  },
  {
    id: 'mass-assignment', number: 18, category: 'Broken access control', difficulty: 'medium',
    title: 'Owner profile over-posting', host: `account.${LAB_DOMAIN}`, entry: '/api/account/profile',
    summary: 'The account profile API accepts fields that the UI never exposes.',
    guide: ['Capture a normal profile update.', 'Compare visible form fields with the JSON object accepted by the API.', 'Test privilege-sensitive fields only in this local app.'],
    flag: flags['mass-assignment']
  },
  {
    id: 'open-redirect', number: 19, category: 'Input validation', difficulty: 'easy',
    title: 'Reservation campaign redirect', host: `www.${LAB_DOMAIN}`, entry: '/go?next=%2Fvehicles',
    summary: 'A marketing redirect trusts the entire supplied destination.',
    guide: ['Find navigation parameters in campaign links.', 'Test how local and absolute destinations are handled.', 'Use a harmless URL you control for validation.'],
    flag: flags['open-redirect']
  },
  {
    id: 'cors-api', number: 20, category: 'API security', difficulty: 'hard',
    title: 'Partner fleet API CORS policy', host: `partners.${LAB_DOMAIN}`, entry: '/api/partners/v1/fleet',
    summary: 'A partner endpoint exposes credentialed data through a permissive cross-origin policy.',
    guide: ['Inspect CORS response headers, not just the JSON body.', 'Build a local proof page on a different origin.', 'Document why wildcard exposure is dangerous for sensitive APIs.'],
    flag: flags['cors-api']
  }
];

function requestHost(req) {
  const header = (req.headers.host || '').toLowerCase();
  if (header.startsWith('[')) return header.slice(1, header.indexOf(']'));
  return header.split(':')[0];
}

function isAllowedHost(host) {
  // Accept direct IP access so a Kali VM can reach the laptop before /etc/hosts is configured.
  return Boolean(hosts[host]) || net.isIP(host) !== 0 || host === 'localhost' || host.endsWith('.e2b.app');
}

function publicChallenge(challenge) {
  const { flag, ...safeChallenge } = challenge;
  return safeChallenge;
}

function createSession(account) {
  const id = crypto.randomUUID();
  sessions.set(id, {
    accountId: account.id,
    email: account.email,
    displayName: account.display_name,
    role: account.role,
    createdAt: new Date().toISOString()
  });
  return id;
}

function sessionFromRequest(req) {
  const id = req.cookies.aurora_session || req.query.session;
  return id ? sessions.get(id) || null : null;
}

function accountFromRequest(req, fallbackToDemo = false) {
  const session = sessionFromRequest(req);
  if (session) return db.get('SELECT id, email, display_name, role, plan, api_key, ctf_flag FROM accounts WHERE id = ?', [session.accountId]);
  return fallbackToDemo ? db.get('SELECT id, email, display_name, role, plan, api_key, ctf_flag FROM accounts WHERE id = 2') : null;
}

function requireAccount(req, res, next) {
  const account = accountFromRequest(req);
  if (!account) return res.status(401).json({ error: 'Owner portal authentication required.' });
  req.account = account;
  return next();
}

function sanitiseAccount(account, includeFlag = false) {
  if (!account) return null;
  const response = {
    id: account.id,
    email: account.email,
    displayName: account.display_name,
    role: account.role,
    plan: account.plan
  };
  if (includeFlag && account.ctf_flag) response.ctfFlag = account.ctf_flag;
  return response;
}

function number(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function fileResponse(res, filename, content) {
  res.type(filename.endsWith('.js') ? 'application/javascript' : 'text/plain').send(content);
}

function locallyResolvableHost(hostname) {
  const clean = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  return [
    'localhost', '127.0.0.1', '0.0.0.0', '::1', '::ffff:127.0.0.1',
    '2130706433', '0x7f000001', `telemetry.${LAB_DOMAIN}`
  ].includes(clean) || clean.endsWith(`.${LAB_DOMAIN}`);
}

function validateLabFetch(rawUrl) {
  const target = new URL(rawUrl);
  if (!['http:', 'https:'].includes(target.protocol)) throw new Error('Only http(s) URLs are supported by the lab previewer.');
  if (!locallyResolvableHost(target.hostname)) throw new Error('Safety guard: this lab may fetch only AuroraDrive or local loopback targets.');
  return target;
}

async function fetchLabTarget(rawUrl) {
  const target = validateLabFetch(rawUrl);
  const response = await fetch(target, { signal: AbortSignal.timeout(3500), redirect: 'manual' });
  const body = await response.text();
  return { target: target.toString(), status: response.status, body: body.slice(0, 6000) };
}

function simulatedDiagnostic(host) {
  const input = String(host || '');
  const command = `ping -c 1 -W 1 ${input}`;
  const injected = input.split(/(?:;|&&|\|\|?|`|\$\()/).slice(1).join(' ').replace(/[)`]/g, '').trim();
  const output = [
    `$ ${command}`,
    'PING 10.42.0.24 (10.42.0.24): 56 data bytes',
    '64 bytes from 10.42.0.24: icmp_seq=0 ttl=64 time=1.27 ms'
  ];

  if (injected) {
    output.push('', '[simulated diagnostic shell output]');
    if (/\b(id|whoami)\b/i.test(injected)) output.push('uid=1001(aurora-svc) gid=1001(aurora-svc) groups=1001(aurora-svc)');
    if (/\bls\b/i.test(injected)) output.push('app  config  fleet  logs  run  tmp');
    if (/cat\s+.*(?:flag|secret)/i.test(injected)) output.push(flags['command-injection']);
    else if (/cat\s+.*passwd/i.test(injected)) output.push('root:x:0:0:root:/root:/bin/false\naurora-svc:x:1001:1001:service:/srv/aurora:/usr/sbin/nologin');
    else if (!/\b(id|whoami|ls)\b/i.test(injected)) output.push(`sh: simulated execution of: ${injected}`);
  }
  return output.join('\n');
}

function unsafeDiagnostic(host) {
  return new Promise(resolve => {
    exec(`ping -c 1 -W 1 ${host} 2>&1`, { timeout: 3500 }, (error, stdout, stderr) => {
      resolve((stdout || stderr || error?.message || '').slice(0, 8000));
    });
  });
}

function createInternalServer() {
  return http.createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    if (req.url.startsWith('/metadata/vehicle-fleet')) {
      return res.end(JSON.stringify({
        service: 'Aurora telemetry metadata',
        region: 'lab-internal-1',
        serviceToken: 'meta_preview_d9c1e0',
        flag: flags['ssrf-metadata']
      }));
    }
    if (req.url.startsWith('/metadata/catalog-import')) {
      return res.end(JSON.stringify({
        service: 'Aurora catalogue importer',
        importBucket: 'lab-only://aurora-catalogue',
        flag: flags['ssrf-filter']
      }));
    }
    if (req.url.startsWith('/health')) return res.end(JSON.stringify({ ok: true, service: 'telemetry-internal' }));
    res.statusCode = 404;
    return res.end(JSON.stringify({ error: 'internal resource not found' }));
  });
}

async function createApp() {
  await db.initializeDatabase();

  // A seeded admin session makes the staging-session challenge reproducible after each restart.
  if (sessions.size === 0) {
    const admin = db.get('SELECT * FROM accounts WHERE id = 4');
    sessions.set('stg_aurora_ops_8f6d19', {
      accountId: admin.id,
      email: admin.email,
      displayName: admin.display_name,
      role: admin.role,
      createdAt: new Date().toISOString()
    });
  }

  const app = express();
  app.disable('x-powered-by');
  app.use(cookieParser());
  app.use(express.urlencoded({ extended: true, limit: '64kb' }));
  app.use(express.json({ limit: '64kb' }));

  // This virtual-host gate makes local subdomain discovery meaningful. It also allows
  // localhost and Arena preview hosts so the app remains usable without DNS setup.
  app.use((req, res, next) => {
    req.labHost = requestHost(req);
    if (!isAllowedHost(req.labHost)) {
      if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Unknown virtual host' });
      return res.status(404).type('text/plain').send('Unknown AuroraDrive virtual host.\n');
    }
    next();
  });

  app.use((req, res, next) => {
    if (!req.cookies.aurora_player) {
      res.cookie('aurora_player', crypto.randomUUID(), { httpOnly: false, sameSite: 'lax' });
    }
    if (!req.cookies.aurora_visitor) {
      // Deliberately client-readable for several account-oriented training exercises.
      res.cookie('aurora_visitor', '2', { httpOnly: false, sameSite: 'lax' });
    }
    res.setHeader('X-Aurora-Lab', 'local-training-target');
    next();
  });

  // A distinct 403 response is useful for virtual-host reconnaissance practice.
  app.use((req, res, next) => {
    if (req.labHost === `admin.${LAB_DOMAIN}`) {
      return res.status(403).type('text/plain').send('AuroraDrive administration host: access denied.\n');
    }
    return next();
  });

  app.get('/healthz', (req, res) => res.json({ ok: true, lab: 'AuroraDrive CTF Lab', port: PORT }));

  // ─── Reconnaissance artefacts ─────────────────────────────────────────────
  app.get('/robots.txt', (req, res) => fileResponse(res, 'robots.txt', `# AuroraDrive public crawler policy\nUser-agent: *\nDisallow: /legacy/\nDisallow: /ops/\nDisallow: /internal-preview/\n\n# migration review is staged on dev.${LAB_DOMAIN}\n`));
  app.get('/sitemap.xml', (req, res) => {
    res.type('application/xml').send(`<?xml version="1.0"?><urlset><url><loc>http://www.${LAB_DOMAIN}/</loc></url><url><loc>http://www.${LAB_DOMAIN}/vehicles</loc></url><url><loc>http://support.${LAB_DOMAIN}/support</loc></url></urlset>`);
  });
  app.get('/.well-known/security.txt', (req, res) => fileResponse(res, 'security.txt', `Contact: security@auroradrive.test\nPolicy: /security\nAcknowledgments: /hall-of-fame\n`));
  app.get('/legacy/release-notes.txt', (req, res) => fileResponse(res, 'release-notes.txt', `AuroraDrive portal 3.8.1 release notes\n- Removed old campaign manifest from nav, retained for rollback.\n- Staging virtual host: dev.${LAB_DOMAIN}\n- Lab verification: ${flags['recon-surface']}\n`));
  app.get('/assets/legacy/portal-config.js', (req, res) => fileResponse(res, 'portal-config.js', `window.__AURORA_RELEASE__ = { version: '3.8.1-lab', apiBase: '/api', partnerHost: 'partners.${LAB_DOMAIN}', supportHost: 'support.${LAB_DOMAIN}' };\n`));
  app.get('/ops/', (req, res) => fileResponse(res, 'ops.txt', 'Operations index migrated to dev preview.\n'));

  // ─── Public company API ───────────────────────────────────────────────────
  app.get('/api/public/vehicles', (req, res) => {
    const vehicles = db.query('SELECT id, model, trim, msrp, range_km, acceleration, summary FROM vehicles WHERE available = 1 ORDER BY msrp');
    res.json({ vehicles });
  });

  // DELIBERATELY VULNERABLE: authentic SQLite query construction for the SQLi lab.
  app.get('/api/public/vehicles/search', (req, res) => {
    const trim = String(req.query.trim || 'Long Range');
    const query = `SELECT id, model, trim, msrp, range_km, acceleration, summary FROM vehicles WHERE trim = '${trim}'`;
    try {
      const vehicles = db.raw(query);
      res.json({ vehicles, query, lab: 'sqli-union' });
    } catch (error) {
      res.status(200).json({ vehicles: [], error: error.message, query, lab: 'sqli-union' });
    }
  });

  app.get('/api/public/news', (req, res) => res.json({ notices: db.query('SELECT * FROM maintenance_notices ORDER BY published_at DESC') }));
  app.get('/api/public/charging', (req, res) => res.json({ sites: db.query('SELECT * FROM charging_sites ORDER BY country, city') }));
  app.get('/api/public/host-map', (req, res) => res.json({ domains: Object.keys(hosts).filter(host => !host.startsWith('admin.')) }));

  // ─── Authentication and account routes ────────────────────────────────────
  // DELIBERATELY VULNERABLE: login query uses raw interpolation.
  app.post('/api/auth/login', (req, res) => {
    const email = String(req.body.email || '');
    const password = String(req.body.password || '');
    const query = `SELECT id, email, display_name, role, plan, ctf_flag FROM accounts WHERE email = '${email}' AND password = '${password}' LIMIT 1`;
    try {
      const account = db.raw(query)[0];
      if (!account) return res.json({ ok: false, message: 'We could not verify those owner credentials.', query });
      const sessionId = createSession(account);
      res.cookie('aurora_session', sessionId, { httpOnly: false, sameSite: 'lax' });
      return res.json({ ok: true, account: sanitiseAccount(account, true), sessionId, query });
    } catch (error) {
      return res.json({ ok: false, message: 'Authentication service rejected the query.', detail: error.message, query });
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    const id = req.cookies.aurora_session;
    if (id) sessions.delete(id);
    res.clearCookie('aurora_session');
    res.json({ ok: true });
  });

  app.get('/api/account/me', requireAccount, (req, res) => {
    const profile = db.get('SELECT phone, home_city, vehicle_vin, preferred_charger, marketing_opt_in FROM owner_profiles WHERE account_id = ?', [req.account.id]);
    const response = { account: sanitiseAccount(req.account, true), profile };
    res.json(response);
  });

  app.get('/api/account/orders', requireAccount, (req, res) => {
    res.json({ orders: db.query('SELECT id, reservation_code, vehicle_model, state, delivery_window FROM orders WHERE account_id = ? ORDER BY id DESC', [req.account.id]) });
  });

  // DELIBERATELY VULNERABLE: authentication exists, but invoice ownership is never checked.
  app.get('/api/account/invoices/:id', requireAccount, (req, res) => {
    const invoice = db.get('SELECT id, account_id, invoice_number, amount, status, document_name, ctf_flag FROM invoices WHERE id = ?', [number(req.params.id)]);
    if (!invoice) return res.status(404).json({ error: 'Invoice not found' });
    res.json({ invoice, requestedBy: req.account.email, lab: 'idor-invoice' });
  });

  // DELIBERATELY VULNERABLE: over-posted fields are accepted, including role.
  app.patch('/api/account/profile', requireAccount, (req, res) => {
    const accepted = ['display_name', 'plan', 'role'];
    const assignments = [];
    const values = [];
    accepted.forEach(field => {
      if (Object.prototype.hasOwnProperty.call(req.body, field)) {
        assignments.push(`${field} = ?`);
        values.push(String(req.body[field]));
      }
    });
    if (!assignments.length) return res.status(400).json({ error: 'No profile fields supplied.' });
    values.push(req.account.id);
    db.run(`UPDATE accounts SET ${assignments.join(', ')} WHERE id = ?`, values);
    const updated = db.get('SELECT id, email, display_name, role, plan, ctf_flag FROM accounts WHERE id = ?', [req.account.id]);
    const session = sessionFromRequest(req);
    if (session) Object.assign(session, { displayName: updated.display_name, role: updated.role });
    res.json({ ok: true, account: sanitiseAccount(updated, true), lab: 'mass-assignment', flag: updated.role === 'admin' ? flags['mass-assignment'] : undefined });
  });

  app.get('/api/admin/owners', requireAccount, (req, res) => {
    if (req.account.role !== 'admin' && req.account.role !== 'executive') return res.status(403).json({ error: 'Owner operations requires an administrator role.' });
    const owners = db.query('SELECT id, email, display_name, role, plan FROM accounts ORDER BY id');
    res.json({ owners, flag: req.account.role === 'admin' ? flags['mass-assignment'] : flags['sqli-login'] });
  });

  // DELIBERATELY VULNERABLE: state change has no CSRF/origin validation.
  app.post('/api/account/preferences', (req, res) => {
    const account = accountFromRequest(req, true);
    const marketingOptIn = req.body.marketingOptIn ? 1 : 0;
    db.run('UPDATE owner_profiles SET marketing_opt_in = ? WHERE account_id = ?', [marketingOptIn, account.id]);
    res.json({ ok: true, message: `Communications preference updated for ${account.email}.`, marketingOptIn: Boolean(marketingOptIn), flag: flags['csrf-preferences'] });
  });

  // DELIBERATELY VULNERABLE: predictable minute-based reset code.
  app.get('/api/auth/reset/window', (req, res) => res.json({ resetWindow: Math.floor(Date.now() / 60000), format: 'minute-based verification' }));
  app.post('/api/auth/reset/verify', (req, res) => {
    const email = String(req.body.email || '');
    const code = String(req.body.code || '');
    const current = Math.floor(Date.now() / 60000);
    if (![String(current - 1), String(current), String(current + 1)].includes(code)) return res.json({ ok: false, message: 'Recovery verification failed.' });
    const account = db.get('SELECT id, email, display_name, role, plan, ctf_flag FROM accounts WHERE email = ?', [email]);
    if (!account) return res.json({ ok: false, message: 'Recovery verification failed.' });
    const sessionId = createSession(account);
    res.cookie('aurora_session', sessionId, { httpOnly: false, sameSite: 'lax' });
    res.json({ ok: true, sessionId, account: sanitiseAccount(account, true), flag: flags['weak-reset'] });
  });

  app.post('/api/auth/token', requireAccount, (req, res) => {
    const token = jwt.sign({ id: req.account.id, email: req.account.email, role: req.account.role }, JWT_SECRET, { expiresIn: '30m' });
    res.json({ token, algorithm: 'HS256' });
  });

  // DELIBERATELY VULNERABLE: fallback accepts an unsigned alg:none JWT.
  app.post('/api/auth/token/verify', (req, res) => {
    const token = String(req.body.token || '');
    try {
      return res.json({ valid: true, payload: jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] }) });
    } catch (_) {
      try {
        const [encodedHeader, encodedPayload] = token.split('.');
        const header = JSON.parse(Buffer.from(encodedHeader, 'base64url').toString('utf8'));
        const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
        if (String(header.alg).toLowerCase() === 'none') return res.json({ valid: true, payload, warning: 'Compatibility verifier accepted an unsigned token.', flag: flags['jwt-none'] });
      } catch (_) {
        // Fall through to the generic invalid-token response.
      }
      return res.json({ valid: false, message: 'Invalid access token.' });
    }
  });

  function tokenPayloadFromRequest(req) {
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!token) return null;
    try {
      return jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
    } catch (_) {
      try {
        const [headerPart, payloadPart] = token.split('.');
        const header = JSON.parse(Buffer.from(headerPart, 'base64url').toString());
        if (String(header.alg).toLowerCase() !== 'none') return null;
        return JSON.parse(Buffer.from(payloadPart, 'base64url').toString());
      } catch (_) {
        return null;
      }
    }
  }

  app.get('/api/admin/command-center', (req, res) => {
    const payload = tokenPayloadFromRequest(req);
    if (!payload || payload.role !== 'admin') return res.status(403).json({ error: 'Administrator token required.' });
    res.json({ status: 'operator access granted', fleet: '12 vehicles pending telemetry review', flag: flags['jwt-none'] });
  });

  // DELIBERATELY VULNERABLE: an exposed staging debugging endpoint leaks active sessions.
  app.get('/api/debug/session-snapshot', (req, res) => {
    if (req.labHost !== `dev.${LAB_DOMAIN}` && req.labHost !== `staging.${LAB_DOMAIN}`) return res.status(404).json({ error: 'Debug route not available on this host.' });
    res.json({ generatedAt: new Date().toISOString(), sessions: Object.fromEntries(sessions), flag: flags['session-leak'] });
  });

  // ─── Support and client-side XSS routes ────────────────────────────────────
  app.get('/api/support/tickets', (req, res) => {
    const tickets = db.query(`SELECT support_tickets.id, support_tickets.subject, support_tickets.message, support_tickets.status, support_tickets.created_at, accounts.display_name
      FROM support_tickets JOIN accounts ON accounts.id = support_tickets.account_id ORDER BY support_tickets.id DESC`);
    res.json({ tickets });
  });

  // DELIBERATELY VULNERABLE: message is persisted without encoding and UI renders it as HTML.
  app.post('/api/support/tickets', (req, res) => {
    const subject = String(req.body.subject || 'Owner support request').slice(0, 120);
    const message = String(req.body.message || '').slice(0, 4000);
    const owner = accountFromRequest(req, true);
    const nextId = number(db.scalar('SELECT COALESCE(MAX(id), 0) + 1 FROM support_tickets'));
    db.run('INSERT INTO support_tickets VALUES (?, ?, ?, ?, ?, ?)', [nextId, owner.id, subject, message, 'open', new Date().toISOString()]);
    res.json({ ok: true, id: nextId, lab: 'stored-xss' });
  });

  app.get('/api/support/agent-context', (req, res) => {
    // This stands in for a support agent's same-origin context in the local lab.
    res.json({ queue: 'owner-care', previewToken: 'agent_preview_4f9c', flag: flags['stored-xss'] });
  });

  app.get('/api/configurator/preview-context', (req, res) => {
    res.json({ savedDesign: 'Astra S / Graphite / Cyan interior lighting', flag: flags['dom-xss'] });
  });

  // ─── SSRF routes ──────────────────────────────────────────────────────────
  app.post('/api/integrations/webhook-preview', async (req, res) => {
    try {
      const result = await fetchLabTarget(String(req.body.url || ''));
      res.json({ ok: true, ...result, lab: 'ssrf-metadata' });
    } catch (error) {
      res.json({ ok: false, error: error.message });
    }
  });

  // DELIBERATELY VULNERABLE: blacklist checks raw strings instead of parsed destination policy.
  app.post('/api/integrations/catalog-preview', async (req, res) => {
    const rawUrl = String(req.body.url || '');
    if (rawUrl.includes('127.0.0.1') || rawUrl.includes('localhost')) return res.json({ ok: false, error: 'Local targets are not allowed by catalogue preview.' });
    try {
      const result = await fetchLabTarget(rawUrl);
      res.json({ ok: true, ...result, lab: 'ssrf-filter' });
    } catch (error) {
      res.json({ ok: false, error: error.message });
    }
  });

  // ─── Command injection and traversal ──────────────────────────────────────
  // In default mode output is a safe shell simulator. Set ENABLE_UNSAFE_OS_COMMANDS=true
  // only inside the included disposable Docker deployment to use a real process shell.
  app.post('/api/diagnostics/ping', async (req, res) => {
    const host = String(req.body.host || '10.42.0.24');
    const output = ENABLE_UNSAFE_OS_COMMANDS ? await unsafeDiagnostic(host) : simulatedDiagnostic(host);
    res.json({ output, execution: ENABLE_UNSAFE_OS_COMMANDS ? 'unsafe-container-shell' : 'safe-lab-simulator', lab: 'command-injection' });
  });

  // DELIBERATELY VULNERABLE: joins requested path without enforcing the intended document directory.
  app.get('/api/documents/download', (req, res) => {
    const requested = String(req.query.file || 'welcome.txt');
    const resolved = path.resolve(DOCUMENT_ROOT, requested);
    // Default containment prevents access outside the repository while retaining a real traversal
    // challenge against bundled lab-data/ops. Unsafe mode removes this extra local-machine guard.
    if (!ENABLE_UNSAFE_FILE_READ && !resolved.startsWith(APP_ROOT)) {
      return res.status(403).json({ error: 'Safety guard blocked access outside AuroraDrive Lab files.' });
    }
    try {
      const content = fs.readFileSync(resolved, 'utf8');
      return res.json({ file: requested, resolvedPath: resolved, content, lab: 'path-traversal' });
    } catch (_) {
      return res.status(404).json({ error: 'Document not found.' });
    }
  });

  // ─── Information disclosure, redirect and partner API ─────────────────────
  app.get('/api/build/diagnostics', (req, res) => {
    res.json({
      build: 'aurora-owner-web 3.8.1-preview',
      environment: 'staging-lab',
      releaseBranch: 'release/3.8',
      telemetryEndpoint: `http://127.0.0.1:${INTERNAL_PORT}/metadata/vehicle-fleet`,
      jwtSigningHint: 'owner-api-hs256-lab',
      debug: true,
      flag: flags['info-disclosure']
    });
  });

  app.get('/api/partners/v1/owner-keys/:accountId', (req, res) => {
    const account = db.get('SELECT id, email, display_name, api_key, ctf_flag FROM accounts WHERE id = ?', [number(req.params.accountId)]);
    if (!account) return res.status(404).json({ error: 'Partner account not found.' });
    res.json({ accountId: account.id, contact: account.email, integrationKey: account.api_key, flag: account.id === 1 ? flags['api-key-idor'] : undefined });
  });

  app.get('/api/partners/v1/fleet', (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Expose-Headers', 'X-Aurora-Lab-Flag');
    res.setHeader('X-Aurora-Lab-Flag', flags['cors-api']);
    res.json({ fleet: [{ region: 'north-america', activeVehicles: 418 }, { region: 'india', activeVehicles: 67 }], partnerToken: 'partner_preview_9e13', message: 'Public preview endpoint' });
  });

  app.options('/api/partners/v1/fleet', (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.sendStatus(204);
  });

  // DELIBERATELY VULNERABLE: unvalidated external redirect target.
  app.get('/go', (req, res) => res.redirect(String(req.query.next || '/')));
  app.get('/api/lab/open-redirect-proof', (req, res) => res.json({ flag: flags['open-redirect'], note: 'Use this endpoint only after validating the redirect in your local lab.' }));

  // ─── Race condition wallet ─────────────────────────────────────────────────
  app.get('/api/wallet', (req, res) => {
    const account = accountFromRequest(req, true);
    const wallet = db.get('SELECT balance, successful_withdrawals FROM referral_wallets WHERE account_id = ?', [account.id]);
    res.json({ balance: wallet.balance, successfulWithdrawals: wallet.successful_withdrawals, flag: wallet.successful_withdrawals >= 5 ? flags['race-condition'] : undefined });
  });

  // DELIBERATELY VULNERABLE: check and update are split by an asynchronous delay.
  app.post('/api/wallet/withdraw', (req, res) => {
    const account = accountFromRequest(req, true);
    const amount = number(req.body.amount);
    const wallet = db.get('SELECT balance FROM referral_wallets WHERE account_id = ?', [account.id]);
    if (!Number.isInteger(amount) || amount <= 0 || wallet.balance < amount) return res.json({ ok: false, message: 'Insufficient referral credit.' });
    const observedBalance = wallet.balance;
    setTimeout(() => {
      db.run('UPDATE referral_wallets SET balance = ?, successful_withdrawals = successful_withdrawals + 1 WHERE account_id = ?', [observedBalance - amount, account.id]);
    }, 180);
    res.json({ ok: true, message: `Withdrawal of ${amount} credits queued.`, displayedBalance: observedBalance - amount });
  });

  app.post('/api/wallet/reset', (req, res) => {
    const account = accountFromRequest(req, true);
    db.run('UPDATE referral_wallets SET balance = 100, successful_withdrawals = 0 WHERE account_id = ?', [account.id]);
    res.json({ ok: true, balance: 100 });
  });

  // ─── CTF progress and course information ──────────────────────────────────
  app.get('/api/ctf/challenges', (req, res) => {
    const player = req.cookies.aurora_player || 'anonymous';
    const solved = [...(ctfProgress.get(player) || new Set())];
    res.json({ challenges: challenges.map(publicChallenge), solved, total: challenges.length });
  });

  app.post('/api/ctf/submit', (req, res) => {
    const submitted = String(req.body.flag || '').trim();
    const challenge = challenges.find(item => item.flag === submitted);
    if (!challenge) return res.json({ ok: false, message: 'That flag is not recognised. Check the exact flag format.' });
    const player = req.cookies.aurora_player || 'anonymous';
    if (!ctfProgress.has(player)) ctfProgress.set(player, new Set());
    ctfProgress.get(player).add(challenge.id);
    return res.json({ ok: true, challengeId: challenge.id, message: `${challenge.title} marked complete.`, solved: [...ctfProgress.get(player)] });
  });

  app.post('/api/lab/reset', (req, res) => {
    db.reset();
    sessions.clear();
    const admin = db.get('SELECT * FROM accounts WHERE id = 4');
    sessions.set('stg_aurora_ops_8f6d19', { accountId: admin.id, email: admin.email, displayName: admin.display_name, role: admin.role, createdAt: new Date().toISOString() });
    ctfProgress.clear();
    res.clearCookie('aurora_session');
    res.json({ ok: true, message: 'Database, sessions, wallet, and CTF progress reset.' });
  });

  app.get('/api/recon/brief', (req, res) => {
    res.json({
      scope: [`*.${LAB_DOMAIN}`, `http://127.0.0.1:${PORT}`],
      excluded: ['Any public host or IP that is not part of your own AuroraDrive Lab instance'],
      suggestedOrder: ['Passive discovery', 'Virtual-host enumeration', 'Content discovery', 'Authentication mapping', 'API testing', 'Manual exploit validation', 'CTF flag submission'],
      internalMetadata: `http://127.0.0.1:${INTERNAL_PORT}/metadata/vehicle-fleet`
    });
  });

  app.use(express.static(path.join(APP_ROOT, 'public'), { index: false }));

  // SPA fallback. API and static findings above retain their own response behaviour.
  app.get('*', (req, res) => res.sendFile(path.join(APP_ROOT, 'public', 'index.html')));

  return app;
}

async function start() {
  const app = await createApp();
  const internalServer = createInternalServer();
  await new Promise(resolve => internalServer.listen(INTERNAL_PORT, '127.0.0.1', resolve));
  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`
╔══════════════════════════════════════════════════════════╗
║  AuroraDrive CTF Lab — intentionally vulnerable          ║
║  Public app:   http://localhost:${PORT}                      ║
║  Internal app: http://127.0.0.1:${INTERNAL_PORT} (SSRF target)        ║
║  Domain:       ${LAB_DOMAIN}                                 ║
║  Challenges:   ${challenges.length} guided objectives                 ║
╚══════════════════════════════════════════════════════════╝

Only run this on a host/network you own. See README.md for Kali VM setup.
`);
  });
  const stop = () => {
    server.close();
    internalServer.close();
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  return { app, server, internalServer };
}

if (require.main === module) {
  start().catch(error => {
    console.error('AuroraDrive Lab failed to start:', error);
    process.exit(1);
  });
}

module.exports = { createApp, createInternalServer, start, challenges, flags };
