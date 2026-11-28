package main

import (
	"github.com/prometheus/client_golang/prometheus"
)

var (
	checksRunTotal = prometheus.NewCounter(prometheus.CounterOpts{
		Name: "monitra_scheduler_checks_run_total",
		Help: "HTTP/TCP checks executed per cycle",
	})
	cycleDuration = prometheus.NewHistogram(prometheus.HistogramOpts{
		Name:    "monitra_scheduler_cycle_duration_seconds",
		Help:    "Scheduler cycle wall time",
		Buckets: prometheus.DefBuckets,
	})
	schedulerErrorsTotal = prometheus.NewCounter(prometheus.CounterOpts{
		Name: "monitra_scheduler_errors_total",
		Help: "Scheduler cycle errors",
	})
)

func init() {
	prometheus.MustRegister(checksRunTotal, cycleDuration, schedulerErrorsTotal)
}
