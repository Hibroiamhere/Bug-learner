# Kali Linux and VirtualBox workflow

This guide is for an **authorized, local-only** AuroraDrive Lab setup. It assumes the app runs on your laptop/host and Kali runs in a VirtualBox guest.

## Recommended networking

### Best: Host-only Adapter

1. In VirtualBox, create/enable a host-only network.
2. Attach it to the Kali VM.
3. Find the host adapter address (often `192.168.56.1`).
4. Make sure Kali can reach it:

```bash
ping -c 1 192.168.56.1
curl -i http://192.168.56.1:3000/healthz
```

This keeps AuroraDrive isolated from your physical LAN.

### Simple alternative: NAT

With many default VirtualBox NAT configurations, Kali can reach services on the host through `10.0.2.2`.

```bash
curl -i http://10.0.2.2:3000/healthz
```

If this does not work, use host-only networking rather than exposing the app on a bridged adapter.

## Add the fictitious company hosts

On Kali:

```bash
sudo nano /etc/hosts
```

Add this template, replacing `HOST_IP` with your host-only/NAT-reachable laptop IP:

```text
HOST_IP auroradrive.test www.auroradrive.test account.auroradrive.test
HOST_IP shop.auroradrive.test support.auroradrive.test charging.auroradrive.test
HOST_IP api.auroradrive.test partners.auroradrive.test dev.auroradrive.test
HOST_IP staging.auroradrive.test admin.auroradrive.test
```

Test the mapping:

```bash
curl -I http://account.auroradrive.test:3000/
curl -I http://dev.auroradrive.test:3000/
```

## Suggested tool order

1. Browser + DevTools: understand the public site.
2. Burp Suite: map requests and responses.
3. `curl`: reproduce a request cleanly.
4. `ffuf` / `feroxbuster`: enumerate your own lab’s hosts/content.
5. `sqlmap`: only after manually confirming an injection hypothesis.
6. Repeater / a small local script: race-condition and API validation exercises.
7. Notes/report: document each finding as though you were sending it to a real program.

## Useful local-only checks

```bash
# Verify that the host is alive and the expected HTTP service is exposed.
nmap -sV -p 3000 HOST_IP

# Public recon files
curl -s http://www.auroradrive.test:3000/robots.txt
curl -s http://www.auroradrive.test:3000/sitemap.xml
curl -s http://www.auroradrive.test:3000/.well-known/security.txt

# Compare named virtual hosts with an unknown host.
curl -i -H 'Host: dev.auroradrive.test' http://HOST_IP:3000/
curl -i -H 'Host: does-not-exist.auroradrive.test' http://HOST_IP:3000/
```

## Burp Suite tips

- Add `auroradrive.test` to Burp scope; do **not** set a wildcard scope that includes real domains.
- Use the embedded browser or configure Firefox manually.
- Start with Proxy HTTP history rather than sending every request to Intruder.
- Save a project file after every few labs so you can revisit your methodology.
- For the SSRF exercises, remember that the target is fetched by the **server**; a browser request to `127.0.0.1:3001` is intentionally not the same thing.

## Reset between exercises

```bash
curl -X POST http://HOST_IP:3000/api/lab/reset \
  -H 'Host: auroradrive.test' \
  -H 'Content-Type: application/json' \
  -d '{}'
```

Resetting clears the in-memory database, sessions, wallet state, and CTF progress.

## What not to do

- Do not port-forward this application to the internet.
- Do not bridge it to a network with other people’s devices.
- Do not add real credentials to the app.
- Do not target a real Tesla/EV/charging/automotive website because you learned a technique here.
- Do not enable `ENABLE_UNSAFE_OS_COMMANDS` or `ENABLE_UNSAFE_FILE_READ` on your normal workstation.
