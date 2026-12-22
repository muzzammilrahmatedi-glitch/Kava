# Dockerfile: resep untuk membuat "image" KAVA.
FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production

# Pasang dependensi dulu (lapisan ini di-cache selama package.json tidak berubah).
COPY package*.json ./
RUN npm install --omit=dev && npm cache clean --force

# Baru salin kode KAVA.
COPY . .

# Jalankan sebagai user biasa (bukan root) demi keamanan.
USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
