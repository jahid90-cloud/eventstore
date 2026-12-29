FROM docker.io/library/node:20-alpine

WORKDIR /backend
COPY lib/message-store ./lib/message-store
RUN cd /backend/lib/message-store && npm install --omit=dev

WORKDIR /backend/aggregators
COPY aggregators/package.json ./
RUN npm install --omit=dev

COPY aggregators/ ./

CMD ["npm", "start"]
