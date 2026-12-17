FROM node:22-alpine AS build

WORKDIR /app

# Install dependencies deterministically
COPY package.json package-lock.json ./
RUN npm ci

# Copy source and build the app
COPY . .
RUN npm run build

# Stage 2: Serve the app with unprivileged Nginx
FROM nginxinc/nginx-unprivileged:alpine

# Copy the build output to Nginx's default public directory
COPY --from=build /app/dist /usr/share/nginx/html

# Custom nginx.conf is mounted via docker-compose (listening on 8080)
EXPOSE 8080

CMD ["nginx", "-g", "daemon off;"]
