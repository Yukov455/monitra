FROM golang:1.22-alpine AS agent-build
WORKDIR /src
COPY agent/go.mod ./
COPY agent/ ./
RUN go mod tidy && CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -ldflags "-s -w" -o monitra-agent-linux-amd64 ./cmd/agent \
 && CGO_ENABLED=0 GOOS=linux GOARCH=arm64 go build -ldflags "-s -w" -o monitra-agent-linux-arm64 ./cmd/agent

FROM node:20-alpine AS build
WORKDIR /app
COPY web/package.json web/package-lock.json* ./
RUN npm install
COPY web/ .
COPY --from=agent-build /src/monitra-agent-linux-amd64 ./public/agent/monitra-agent-linux-amd64
COPY --from=agent-build /src/monitra-agent-linux-arm64 ./public/agent/monitra-agent-linux-arm64
COPY api/app/static/agent-install.sh ./public/agent/install.sh
ARG VITE_KEYCLOAK_URL=http://localhost/auth
ARG VITE_KEYCLOAK_REALM=monitra
ARG VITE_KEYCLOAK_CLIENT_ID=monitra-web
ARG VITE_API_URL=/api/v1
ARG VITE_APP_URL=http://localhost
ARG VITE_DEMO_MODE=false
ARG VITE_SENTRY_DSN=
ENV VITE_KEYCLOAK_URL=$VITE_KEYCLOAK_URL
ENV VITE_KEYCLOAK_REALM=$VITE_KEYCLOAK_REALM
ENV VITE_KEYCLOAK_CLIENT_ID=$VITE_KEYCLOAK_CLIENT_ID
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_APP_URL=$VITE_APP_URL
ENV VITE_DEMO_MODE=$VITE_DEMO_MODE
ENV VITE_SENTRY_DSN=$VITE_SENTRY_DSN
RUN npm run build

FROM nginx:1.27-alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY web/nginx-spa.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
