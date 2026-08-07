# Safer default runtime for AuroraDrive CTF Lab.
# The app is intentionally vulnerable: do not publish this image or run it with host mounts/secrets.
FROM node:22-bookworm-slim

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY --chown=node:node . .

ENV NODE_ENV=production
ENV PORT=3000
ENV INTERNAL_PORT=3001
ENV LAB_DOMAIN=auroradrive.test

EXPOSE 3000

USER node
CMD ["npm", "start"]
