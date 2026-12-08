# React web app image: Vite builds static files, nginx serves them and forwards /api and /socket.io to the API.
# Build:  docker build -t charge-hub-web ./client

FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
