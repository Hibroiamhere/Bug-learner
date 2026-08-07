# AuroraDrive Challenge Map

This map explains the **learning objective** for each challenge without publishing flags or exact exploitation strings. Use the in-app Academy for the appropriate starting host and progressive guide.

| # | Challenge | Primary skill | Common tooling in a local lab | What to document |
|---:|---|---|---|---|
| 01 | Map the digital footprint | Passive recon, content discovery | Browser, `curl`, `feroxbuster` | Discovered artefact, exposure impact |
| 02 | Owner authentication bypass | SQL injection authentication testing | Burp Repeater, `sqlmap` after manual validation | Request, authentication impact, parameterized-query fix |
| 03 | Vehicle catalogue extraction | UNION/data extraction concepts | Burp, `sqlmap` | Column shape, exposed data, query parameterization |
| 04 | Cross-account invoice | BOLA/IDOR | Browser, Burp Repeater | Low-privilege vs foreign object proof, ownership check |
| 05 | Partner key enumeration | API object authorization | `curl`, Burp | Key exposure, tenant authorization design |
| 06 | Support queue XSS | Stored XSS and output encoding | Browser DevTools, Burp | Sink/source, impact, contextual output encoding |
| 07 | Configurator DOM XSS | DOM source-to-sink tracing | DevTools | Fragment source, unsafe sink, safe DOM API alternative |
| 08 | Communication CSRF | Cross-origin state-change testing | Browser, local proof page | Missing origin/token check, SameSite/CSRF-token fix |
| 09 | Predictable recovery | Token entropy and recovery design | Burp Repeater | Predictable value, expiration, secure random replacement |
| 10 | JWT algorithm confusion | JWT verification policy | JWT tooling, Burp | Accepted algorithm, strict allowlist remediation |
| 11 | Staging session reuse | Session leakage and host discovery | `ffuf`, Burp | Debug endpoint, session scope/HttpOnly/Secure controls |
| 12 | Webhook SSRF | Server-side request behavior | Burp, local collaborator-style logs | Request origin, egress allowlist/denylist design |
| 13 | Catalogue import SSRF | URL parsing versus raw blacklist | Burp | Bypass class, parsed-IP validation/egress controls |
| 14 | Diagnostic command injection | Shell metacharacter handling | Burp; safe simulator by default | Unsafe command construction, `execFile`/allowlist fix |
| 15 | Document traversal | Path normalization and authorization | Browser, Burp | Traversal proof, canonical-path containment fix |
| 16 | Release diagnostics | Sensitive debug data | Browser, content discovery | Leaked config, remove/authorize debug routes |
| 17 | Referral wallet race | Concurrency/TOCTOU | Repeater group, local script | Parallel requests, atomic transaction/lock fix |
| 18 | Profile over-posting | Mass assignment | Burp Repeater | UI/API field difference, DTO/allowlist fix |
| 19 | Campaign redirect | Redirect validation | Browser, `curl` | Redirect target handling, same-origin allowlist |
| 20 | Partner CORS policy | Cross-origin data exposure | Browser, `curl -I` | CORS headers, trusted-origin and credential policy |

## Suggested reporting template

For every challenge, write a short report with:

1. **Title** — vulnerability type + affected feature.
2. **Severity** — explain likelihood and real-world impact.
3. **Affected host/endpoint** — include the exact local URL.
4. **Preconditions** — account role/session needed, if any.
5. **Steps to reproduce** — minimal and safe.
6. **Evidence** — request/response snippets and screenshots.
7. **Impact** — what an attacker could access/change/execute.
8. **Remediation** — actionable code/configuration changes.
9. **Retest plan** — how to verify the fix.

The value is in understanding and reporting accurately, not only submitting a flag.
