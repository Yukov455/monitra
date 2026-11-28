package main

import "strings"

// defaultIncidentMessage is used when opening an incident without a status message.
func defaultIncidentMessage(msg string) string {
	if strings.TrimSpace(msg) == "" {
		return "Monitor is DOWN"
	}
	return msg
}

// isDownStatus is true when the check event should open/refresh an incident.
func isDownStatus(status string) bool {
	return strings.EqualFold(status, "down")
}

// isRecoveryStatus is true when open incidents for the check should be resolved.
func isRecoveryStatus(status string) bool {
	return strings.EqualFold(status, "up")
}

// shouldDispatchDownAlert is true only for newly opened incidents (not duplicates).
func shouldDispatchDownAlert(isNewIncident bool) bool {
	return isNewIncident
}
