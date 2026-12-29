FROM docker.io/library/node:20-alpine

WORKDIR /app
COPY package.json ./
RUN apk add --no-cache --virtual .build-deps python3 make g++ \
    && npm install --omit=dev \
    && apk del .build-deps

COPY . .

CMD ["npm", "start"]
