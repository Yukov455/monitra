FROM golang:1.22-alpine AS build
WORKDIR /src
COPY pkg/metrics ./pkg/metrics
WORKDIR /src/alerter
COPY alerter/go.mod alerter/go.sum* ./
RUN go mod download 2>/dev/null || true
COPY alerter/ .
RUN go mod tidy && CGO_ENABLED=0 go build -o /alerter .

FROM alpine:3.20
RUN apk add --no-cache ca-certificates
COPY --from=build /alerter /alerter
EXPOSE 9102
CMD ["/alerter"]
