# AuroraDrive CTF Lab

> **A realistic, deliberately vulnerable electric-vehicle company for authorized local bug-bounty, web-pentesting, and CTF practice.**

AuroraDrive is an **original fictional brand**—it is not Tesla and is not connected to any real company. It is designed to feel like a modern EV/owner platform: public marketing pages, owner accounts, vehicle catalogue, charging network, partner APIs, support desk, staging hosts, internal metadata, and a guided CTF path.

The goal is not to click a toy “exploit” button. Run the target on **your laptop**, access it from **Kali Linux in VirtualBox**, perform reconnaissance, intercept requests, discover routes and subdomains, validate findings, capture flags, and write proper reports.

![AuroraDrive electric vehicle hero](public/assets/aurora-hero.png)

---

## ⚠️ Read this first — local lab only

This project intentionally contains real insecure patterns, including SQL injection, IDOR, stored/DOM XSS, CSRF, session exposure, SSRF, command injection simulation, path traversal, race conditions, and leaked configuration.

- Run it **only on a laptop/VM/network you own**.
- Do **not** expose port `3000` to the public internet or forward it through your router.
- Do **not** use real passwords, API keys, files, accounts, or company domains.
- Prefer Docker or a disposable VM.
- The unsafe OS-command and unrestricted file-read modes are **off by default**. Do not enable them except in a throwaway isolated container.

> Practice only against systems where you have explicit permission. This repository is a local training target, not a scanning tool for real sites.

---

## What you get

### A realistic company surface

- Premium fictional EV-company landing site
- Vehicle catalogue and filter API
- Charging-network status
- Owner portal, orders, invoices, credits, profiles, JWTs, and sessions
- Support-ticket desk
- Vehicle configurator with share links
- Partner API and CORS policy
- Marketing redirects
- Developer/staging virtual hosts
- Internal-only metadata service for SSRF practice

### Learning modes

| Mode | Purpose |
|---|---|
| **Recon brief** | Scope, Kali/VirtualBox setup, host mapping, methodology, safe command examples |
| **Guided Academy** | Easy-to-hard objectives with a starting host, endpoint, and step-by-step learning path |
| **CTF mode** | Minimal spoilers: target surface, objective, difficulty, and flag submission |
| **Owner portal** | Realistic workflows for request interception and API testing |

### 20 guided CTF objectives

| # | Area | Objective | Difficulty |
|---:|---|---|---|
| 01 | Recon | Map the digital footprint | Easy |
| 02 | SQL injection | Owner portal authentication bypass | Easy |
| 03 | SQL injection | Vehicle catalogue extraction | Medium |
| 04 | Access control | Cross-account invoice access (IDOR) | Easy |
| 05 | API exposure | Partner key enumeration | Medium |
| 06 | XSS | Support queue stored XSS | Medium |
| 07 | XSS | Configurator DOM XSS | Hard |
| 08 | CSRF | Owner communication preference | Easy |
| 09 | Authentication | Predictable recovery window | Medium |
| 10 | Authentication | JWT algorithm confusion | Medium |
| 11 | Sessions | Staging session reuse | Hard |
| 12 | SSRF | Webhook preview fetcher | Easy |
| 13 | SSRF | Catalogue-import blacklist bypass | Medium |
| 14 | Command injection | Remote diagnostic utility | Medium |
| 15 | Path traversal | Owner document viewer | Medium |
| 16 | Information disclosure | Release diagnostics exposure | Easy |
| 17 | Race condition | Referral-credit withdrawal | Hard |
| 18 | Access control | Owner profile mass assignment | Medium |
| 19 | Input validation | Reservation campaign open redirect | Easy |
| 20 | API security | Partner fleet CORS policy | Hard |

The live Academy has the guided locations and methodology. CTF mode hides the walk-through so you can practice independently.

---

## Quick start

### Option A — Docker (recommended)

```bash
git clone https://github.com/Hibroiamhere/Bug-learner.git
cd Bug-learner
docker compose up --build
```

Open:

```text
http://localhost:3000
```

The public web application listens on port `3000`. The SSRF metadata service listens only on `127.0.0.1:3001` **inside the host/container context** and is intentionally not published.

Stop it with:

```bash
docker compose down
```

### Option B — Node.js

Requirements: **Node.js 20+**.

```bash
npm install
npm start
```

Then open:

```text
http://localhost:3000
```

Useful commands:

```bash
npm test             # database and application checks
npm run smoke        # starts an ephemeral app instance and checks core flows
npm run lab:hosts    # prints the AuroraDrive /etc/hosts template
```

---

## Kali Linux + VirtualBox setup

The simplest layout is:

```text
Laptop / host machine                    Kali VM
────────────────────                    ───────
AuroraDrive on :3000  <──────────────>  Browser, Burp, curl, ffuf, sqlmap
```

### 1. Start AuroraDrive on your laptop

```bash
npm start
# or: docker compose up --build
```

### 2. Find a host IP reachable from Kali

Use a **host-only** adapter if possible. A common VirtualBox host-only IP is `192.168.56.1`.

With default NAT, `10.0.2.2` often reaches the host from the Kali guest. Verify rather than assuming:

```bash
curl http://HOST_IP:3000/healthz
```

### 3. Add fictional subdomains in Kali

On Kali, edit `/etc/hosts` and replace `HOST_IP`:

```text
HOST_IP auroradrive.test www.auroradrive.test account.auroradrive.test
HOST_IP shop.auroradrive.test support.auroradrive.test charging.auroradrive.test
HOST_IP api.auroradrive.test partners.auroradrive.test dev.auroradrive.test
HOST_IP staging.auroradrive.test admin.auroradrive.test
```

Now browse from Kali:

```text
http://www.auroradrive.test:3000
http://account.auroradrive.test:3000
http://dev.auroradrive.test:3000
```

> Keep the `:3000` while using this simple setup. The project does not require external DNS, an internet connection, or a real domain.

### 4. Configure Burp Suite

Set Kali’s browser proxy to Burp’s listener, usually `127.0.0.1:8080`. Visit the AuroraDrive site, turn Intercept on, and learn the normal requests before changing anything.

---

## Recon methodology

Use the same ordered process you would use during an authorized web assessment:

1. **Confirm scope** — only your local AuroraDrive IP/domain.
2. **Discover hosts** — map known hosts, then fuzz `Host` headers.
3. **Discover content** — inspect `robots.txt`, `sitemap.xml`, JavaScript, headers, and wordlist results.
4. **Map functionality** — account, shop, support, developer, partner, and API surfaces.
5. **Authenticate normally first** — understand expected behavior before testing authorization.
6. **Test manually** — validate each suspected bug with a minimal, safe proof.
7. **Use automation thoughtfully** — tools help scale a hypothesis; they do not replace understanding.
8. **Document impact and remediation** — write a report for every solved challenge.

### Local-only examples

Replace `HOST_IP` with **your own laptop’s reachable IP**.

```bash
# Basic HTTP/service verification
nmap -sV -p 3000 HOST_IP

# Read public recon artifacts
curl -i http://HOST_IP:3000/robots.txt
curl -i http://HOST_IP:3000/sitemap.xml

# Host-header / virtual-host enumeration against your local instance
ffuf -u http://HOST_IP:3000/ \
  -H 'Host: FUZZ.auroradrive.test' \
  -w /usr/share/seclists/Discovery/DNS/subdomains-top1million-5000.txt

# Directory/content discovery against your local target
feroxbuster -u http://HOST_IP:3000 \
  -w /usr/share/seclists/Discovery/Web-Content/common.txt

# SQL testing only against the lab's local vehicle filter
sqlmap -u "http://HOST_IP:3000/api/public/vehicles/search?trim=Long%20Range" \
  --dbms=SQLite --batch --tables
```

Do not copy these commands to real organizations or public IPs.

---

## Virtual hosts and internal service

| Host | Intended surface |
|---|---|
| `www.auroradrive.test` | Public company website |
| `account.auroradrive.test` | Owner portal and account workflows |
| `shop.auroradrive.test` | Vehicle catalogue and reservation flow |
| `support.auroradrive.test` | Support queue and diagnostics |
| `charging.auroradrive.test` | Charging network |
| `api.auroradrive.test` | API/integration surface |
| `partners.auroradrive.test` | Partner API |
| `dev.auroradrive.test` | Preview/developer artefacts |
| `staging.auroradrive.test` | Staging virtual host |
| `admin.auroradrive.test` | Deliberately restricted host useful for recon comparison |
| `127.0.0.1:3001` | Internal metadata service — SSRF target only |

Unknown virtual hosts respond differently from recognised ones to make local vhost reconnaissance meaningful.

---

## Safety switches

By default, command injection returns output from a **safe lab shell simulator**, and path traversal is contained inside the repository’s bundled lab files.

| Variable | Default | Meaning |
|---|---:|---|
| `PORT` | `3000` | Public web-app port |
| `INTERNAL_PORT` | `3001` | Internal SSRF metadata service port |
| `LAB_DOMAIN` | `auroradrive.test` | Fictional host suffix |
| `ENABLE_UNSAFE_OS_COMMANDS` | `false` | Enables an actual host/container shell for the command-injection route |
| `ENABLE_UNSAFE_FILE_READ` | `false` | Allows traversal outside the repository root |

**Do not enable the last two on your normal laptop.** If you absolutely need to compare behavior, do it in a disposable unprivileged Docker/VM environment with no secrets or host mounts.

---

## Resetting the lab

The UI provides wallet resets. To reset all seed data, sessions, and CTF progress:

```bash
curl -X POST http://localhost:3000/api/lab/reset \
  -H 'Content-Type: application/json' \
  -d '{}'
```

A server restart also resets all in-memory data.

---

## Project layout

```text
server.js                    Express app, virtual hosts, API routes, CTF state
database.js                  In-memory SQLite-compatible sql.js database
public/                      Modern AuroraDrive frontend
lab-data/                    Contained files for the traversal exercise
docs/KALI-SETUP.md           Detailed host/Kali workflow
docs/CHALLENGE-MAP.md        Challenge-to-skill map (no flags)
test/                        Node built-in tests
Dockerfile                   Safer containerised run path
docker-compose.yml           One-command local launch
```

## License

MIT — use only for legal, authorized security education.
