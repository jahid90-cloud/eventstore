FROM docker.io/library/node:20-alpine

WORKDIR /backend
COPY lib/message-store ./lib/message-store
RUN cd /backend/lib/message-store && npm install --omit=dev

WORKDIR /backend/components
COPY components/package.json ./
RUN npm install --omit=dev && mkdir -p /tmp/emails

COPY components/ ./

CMD ["npm", "start"]
