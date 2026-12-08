FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json* ./
COPY .npmrc ./
RUN npm install --no-audit --no-fund
COPY . .
ENV WHATSAPP_HOST=0.0.0.0
EXPOSE 4320
CMD ["npm", "start"]
