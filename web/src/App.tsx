import { Navigate, Route, Routes } from 'react-router-dom'
import { AdminGuard } from './components/AdminGuard'
import { AnalyticsListener } from './components/AnalyticsListener'
import { AppLayout } from './components/Layout'
import { useAuth } from './context/AuthContext'
import { ru } from './lib/i18n'
import { AdminLayout } from './pages/admin/AdminLayout'
import { AdminDashboard } from './pages/admin/AdminDashboard'
import { AdminOrgs } from './pages/admin/AdminOrgs'
import { AdminUserDetail } from './pages/admin/AdminUserDetail'
import { AdminUsers } from './pages/admin/AdminUsers'
import { Account } from './pages/Account'
import { ApiKeys } from './pages/ApiKeys'
import { AddMonitor } from './pages/AddMonitor'
import { AlertContacts } from './pages/AlertContacts'
import { Integrations } from './pages/Integrations'
import { Dashboard } from './pages/Dashboard'
import { Incidents } from './pages/Incidents'
import { IncidentDetail } from './pages/IncidentDetail'
import { Login } from './pages/Login'
import { Register } from './pages/Register'
import { Maintenance } from './pages/Maintenance'
import { MonitorDetail } from './pages/MonitorDetail'
import { RackDetail } from './pages/RackDetail'
import { Racks } from './pages/Racks'
import { StatusPageEdit } from './pages/StatusPageEdit'
import { StatusPageNew } from './pages/StatusPageNew'
import { StatusPages } from './pages/StatusPages'
import { StatusPublic } from './pages/StatusPublic'
import { Team } from './pages/Team'
import { AuditLog } from './pages/AuditLog'
import { Support } from './pages/Support'
import { SupportTicketDetail } from './pages/SupportTicketDetail'
import { InviteAccept } from './pages/InviteAccept'
import { RequirePermission } from './components/RequirePermission'
import { AdminAudit } from './pages/admin/AdminAudit'
import { AdminSupport } from './pages/admin/AdminSupport'
import { TasksBoard } from './pages/tasks/TasksBoard'
import { TaskDetail } from './pages/tasks/TaskDetail'
import { TaskNew } from './pages/tasks/TaskNew'
import { TaskReports } from './pages/tasks/TaskReports'
import { Logs } from './pages/Logs'
import { ServerTelemetry } from './pages/ServerTelemetry'
import { AgentInstall } from './pages/AgentInstall'
import { AccessLayout } from './pages/access/AccessLayout'
import {
  Access2FA,
  AccessApiKeys,
  AccessAudit,
  AccessGroups,
  AccessRoles,
  AccessSSO,
  AccessUsers,
} from './pages/access/AccessPages'

function Protected({ children }: { children: React.ReactNode }) {
  const { ready, authenticated, demoMode } = useAuth()
  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--cabinet-bg)] text-[var(--cabinet-muted)]">
        {ru.common.loading}
      </div>
    )
  }
  if (!authenticated && !demoMode) {
    return <Navigate to="/login" replace />
  }
  return <>{children}</>
}

export default function App() {
  return (
    <>
      <AnalyticsListener />
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/status/:slug" element={<StatusPublic />} />
        <Route path="/invite/:token" element={<InviteAccept />} />
        <Route
          path="/admin"
          element={
            <Protected>
              <AdminGuard>
                <AdminLayout />
              </AdminGuard>
            </Protected>
          }
        >
          <Route index element={<AdminDashboard />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="users/:id" element={<AdminUserDetail />} />
          <Route path="orgs" element={<AdminOrgs />} />
          <Route path="audit" element={<AdminAudit />} />
          <Route path="support" element={<AdminSupport />} />
        </Route>
        <Route
          element={
            <Protected>
              <AppLayout />
            </Protected>
          }
        >
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/racks" element={<Racks />} />
          <Route path="/racks/:id" element={<RackDetail />} />
          <Route path="/monitors/new" element={<AddMonitor />} />
          <Route path="/agents/install/:installKey" element={<AgentInstall />} />
          <Route path="/monitors/:id" element={<MonitorDetail />} />
          <Route
            path="/servers/:host"
            element={
              <RequirePermission resource="monitors">
                <ServerTelemetry />
              </RequirePermission>
            }
          />
          <Route path="/incidents" element={<Incidents />} />
          <Route path="/incidents/:id" element={<IncidentDetail />} />
          <Route
            path="/tasks"
            element={
              <RequirePermission resource="tasks">
                <TasksBoard />
              </RequirePermission>
            }
          />
          <Route
            path="/tasks/new"
            element={
              <RequirePermission resource="tasks" level="write">
                <TaskNew />
              </RequirePermission>
            }
          />
          <Route
            path="/tasks/reports"
            element={
              <RequirePermission resource="tasks">
                <TaskReports />
              </RequirePermission>
            }
          />
          <Route
            path="/tasks/:id"
            element={
              <RequirePermission resource="tasks">
                <TaskDetail />
              </RequirePermission>
            }
          />
          <Route
            path="/logs"
            element={
              <RequirePermission resource="monitors">
                <Logs />
              </RequirePermission>
            }
          />
          <Route path="/alert-contacts" element={<AlertContacts />} />
          <Route path="/integrations" element={<Integrations />} />
          <Route path="/status-pages" element={<StatusPages />} />
          <Route path="/status-pages/new" element={<StatusPageNew />} />
          <Route path="/status-pages/:id/edit" element={<StatusPageEdit />} />
          <Route path="/maintenance" element={<Maintenance />} />
          <Route
            path="/team"
            element={
              <RequirePermission resource="team">
                <Team />
              </RequirePermission>
            }
          />
          <Route
            path="/audit"
            element={
              <RequirePermission resource="audit">
                <AuditLog />
              </RequirePermission>
            }
          />
          <Route
            path="/support"
            element={
              <RequirePermission resource="support">
                <Support />
              </RequirePermission>
            }
          />
          <Route
            path="/support/:id"
            element={
              <RequirePermission resource="support">
                <SupportTicketDetail />
              </RequirePermission>
            }
          />
          <Route path="/account" element={<Account />} />
          <Route path="/account/api-keys" element={<ApiKeys />} />
          <Route
            path="/settings/access"
            element={
              <RequirePermission resource="team">
                <AccessLayout />
              </RequirePermission>
            }
          >
            <Route index element={<Navigate to="users" replace />} />
            <Route path="users" element={<AccessUsers />} />
            <Route path="roles" element={<AccessRoles />} />
            <Route path="groups" element={<AccessGroups />} />
            <Route path="api-keys" element={<AccessApiKeys />} />
            <Route path="audit" element={<AccessAudit />} />
            <Route path="2fa" element={<Access2FA />} />
            <Route path="sso" element={<AccessSSO />} />
          </Route>
          <Route path="/settings" element={<Navigate to="/account" replace />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  )
}
