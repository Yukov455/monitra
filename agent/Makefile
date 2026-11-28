.PHONY: agent-build agent-linux agent-windows ingest-build

AGENT_VERSION ?= 1.0.0

agent-build:
	cd agent && go mod tidy && CGO_ENABLED=0 go build -ldflags "-s -w -X main.version=$(AGENT_VERSION)" -o ../dist/monitra-agent ./cmd/agent

agent-linux:
	cd agent && GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -ldflags "-s -w" -o ../dist/monitra-agent-linux-amd64 ./cmd/agent
	cd agent && GOOS=linux GOARCH=arm64 CGO_ENABLED=0 go build -ldflags "-s -w" -o ../dist/monitra-agent-linux-arm64 ./cmd/agent

agent-windows:
	cd agent && GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -ldflags "-s -w" -o ../dist/monitra-agent-windows-amd64.exe ./cmd/agent

ingest-build:
	cd ingest && go mod tidy && CGO_ENABLED=0 go build -o ../dist/ingest .
