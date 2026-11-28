import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { isPlatformAdmin } from '../lib/adminAccess'
import { ru } from '../lib/i18n'

export function AdminGuard({ children }: { children: React.ReactNode }) {
  const { ready, user } = useAuth()

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface text-muted">
        {ru.common.loading}
      </div>
    )
  }

  if (!isPlatformAdmin(user)) {
    return <Navigate to="/dashboard" replace />
  }

  return <>{children}</>
}
