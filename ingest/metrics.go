package main

import (
	"net/http"
	"strconv"
	"time"

	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promhttp"
)

var (
	ingestRequestsTotal = prometheus.NewCounterVec(prometheus.CounterOpts{
		Name: "monitra_ingest_requests_total",
		Help: "Ingest HTTP requests",
	}, []string{"path", "method", "status"})
	ingestErrorsTotal = prometheus.NewCounterVec(prometheus.CounterOpts{
		Name: "monitra_ingest_errors_total",
		Help: "Ingest handler errors",
	}, []string{"path", "reason"})
	ingestDuration = prometheus.NewHistogramVec(prometheus.HistogramOpts{
		Name:    "monitra_ingest_duration_seconds",
		Help:    "Ingest request duration",
		Buckets: prometheus.DefBuckets,
	}, []string{"path"})
)

func init() {
	prometheus.MustRegister(ingestRequestsTotal, ingestErrorsTotal, ingestDuration)
}

func registerMetrics(mux *http.ServeMux) {
	mux.Handle("/metrics", promhttp.Handler())
}

type responseWriter struct {
	http.ResponseWriter
	status int
}

func (w *responseWriter) WriteHeader(code int) {
	w.status = code
	w.ResponseWriter.WriteHeader(code)
}

func metricsMiddleware(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/metrics" || r.URL.Path == "/health" {
			next(w, r)
			return
		}
		start := time.Now()
		rw := &responseWriter{ResponseWriter: w, status: http.StatusOK}
		next(rw, r)
		path := r.URL.Path
		ingestRequestsTotal.WithLabelValues(path, r.Method, strconv.Itoa(rw.status)).Inc()
		ingestDuration.WithLabelValues(path).Observe(time.Since(start).Seconds())
	}
}

func recordIngestError(path, reason string) {
	ingestErrorsTotal.WithLabelValues(path, reason).Inc()
}
