FROM golang:1.22-alpine AS build
WORKDIR /src
COPY go.mod go.sum* ./
RUN go mod download 2>/dev/null || true
COPY . .
RUN go mod tidy && CGO_ENABLED=0 go build -o /ingest .

FROM alpine:3.19
RUN apk add --no-cache ca-certificates
COPY --from=build /ingest /usr/local/bin/ingest
EXPOSE 8081
CMD ["ingest"]
