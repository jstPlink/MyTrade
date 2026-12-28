# MyTrade su Docker: nessuna dipendenza npm, solo Node.
FROM node:22-slim
WORKDIR /app
COPY *.js impostazioni.json versioni.json ./
COPY public ./public
COPY strategie ./strategie
# dati, diario e chiavi stanno FUORI dall'immagine (volumi in docker-compose.yaml)
ENV NODE_ENV=production BOT_HOST=0.0.0.0 BOT_NOBROWSER=1 TZ=Europe/Rome
EXPOSE 8765
HEALTHCHECK --interval=60s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:8765/salute').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
