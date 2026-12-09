FROM node:22-alpine

WORKDIR /app

COPY package.json serve.js index.html styles.css ./
COPY src ./src
COPY assets ./assets

ENV DATA_DIR=/data
ENV PORT=8080

RUN mkdir -p /data

EXPOSE 8080

CMD ["node", "serve.js"]
