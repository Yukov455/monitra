FROM golang:1.22-alpine AS build
WORKDIR /src
COPY pkg/metrics ./pkg/metrics
WORKDIR /src/scheduler
COPY scheduler/go.mod scheduler/go.sum* ./
RUN go mod download 2>/dev/null || true
COPY scheduler/ .
RUN go mod tidy && CGO_ENABLED=0 go build -o /scheduler .

FROM alpine:3.20
RUN apk add --no-cache ca-certificates iputils
COPY --from=build /scheduler /scheduler
EXPOSE 9101
CMD ["/scheduler"]
