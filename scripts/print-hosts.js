const domain = process.env.LAB_DOMAIN || 'auroradrive.test';
console.log(`# Replace HOST_IP with the laptop IP reachable from Kali.
HOST_IP ${domain} www.${domain} account.${domain}
HOST_IP shop.${domain} support.${domain} charging.${domain}
HOST_IP api.${domain} partners.${domain} dev.${domain}
HOST_IP staging.${domain} admin.${domain}`);
