package main

import (
	"github.com/prometheus/client_golang/prometheus"
)

var (
	alertsDispatchedTotal = prometheus.NewCounterVec(prometheus.CounterOpts{
		Name: "monitra_alerts_dispatched_total",
		Help: "Alert dispatches by channel",
	}, []string{"channel"})
	emailsSentTotal = prometheus.NewCounter(prometheus.CounterOpts{
		Name: "monitra_alerter_emails_sent_total",
		Help: "Alert emails sent successfully",
	})
	emailsFailedTotal = prometheus.NewCounter(prometheus.CounterOpts{
		Name: "monitra_alerter_emails_failed_total",
		Help: "Alert email send failures",
	})
	incidentsOpenedTotal = prometheus.NewCounter(prometheus.CounterOpts{
		Name: "monitra_incidents_opened_total",
		Help: "New incidents opened by alerter",
	})
)

func init() {
	prometheus.MustRegister(alertsDispatchedTotal, emailsSentTotal, emailsFailedTotal, incidentsOpenedTotal)
}
