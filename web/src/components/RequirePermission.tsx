import { Navigate } from 'react-router-dom'
import { usePermissions } from '../context/PermissionsContext'
import { ru } from '../lib/i18n'

export function RequirePermission({
  resource,
  level = 'read',
  children,
}: {
  resource: string
  level?: 'read' | 'write'
  children: React.ReactNode
}) {
  const { can, loading } = usePermissions()
  if (loading) {
    return (
      <div className="p-8 text-muted">{ru.common.loading}</div>
    )
  }
  if (!can(resource, level)) {
    return <Navigate to="/dashboard" replace />
  }
  return <>{children}</>
}
