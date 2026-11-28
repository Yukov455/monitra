import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { api } from '../lib/api'
import { roleLabels } from '../lib/permissionsUi'
import { ru } from '../lib/i18n'

export function InviteAccept() {
  const { token } = useParams<{ token: string }>()
  const { authenticated, ready, login } = useAuth()
  const navigate = useNavigate()
  const [preview, setPreview] = useState<{
    org_name: string
    email: string
    role: string
  } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!token) return
    api
      .previewInvite(token)
      .then((p) => setPreview({ org_name: p.org_name, email: p.email, role: p.role }))
      .catch(() => setError(ru.team.inviteInvalid))
  }, [token])

  useEffect(() => {
    if (!ready || !authenticated || !token) return
    api
      .acceptInvite(token)
      .then(() => navigate('/dashboard', { replace: true }))
      .catch((e) => setError(e instanceof Error ? e.message : ru.team.inviteInvalid))
  }, [ready, authenticated, token, navigate])

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="card max-w-md p-8 text-center">
          <p className="text-down">{error}</p>
          <Link to="/login" className="btn-primary mt-4 inline-block">
            {ru.auth.loginSubmit}
          </Link>
        </div>
      </div>
    )
  }

  if (!preview) {
    return (
      <div className="flex min-h-screen items-center justify-center text-muted">
        {ru.common.loading}
      </div>
    )
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="card max-w-md space-y-4 p-8">
        <h1 className="text-xl font-extrabold text-ink">{ru.team.invitePageTitle}</h1>
        <p className="text-muted">
          {ru.team.invitePageBody(preview.org_name, preview.email, roleLabels[preview.role as keyof typeof roleLabels] ?? preview.role)}
        </p>
        {!authenticated && token && (
          <>
            <button
              type="button"
              className="btn-primary w-full"
              onClick={() =>
                login(
                  preview.email,
                  `${window.location.origin}/invite/${token}`,
                )
              }
            >
              {ru.auth.loginSubmit}
            </button>
            <p className="text-center text-sm text-muted">
              {ru.auth.noAccount}{' '}
              <Link
                to={`/register?${new URLSearchParams({
                  email: preview.email,
                  invite: token,
                }).toString()}`}
                className="font-semibold text-accent-600 hover:underline"
              >
                {ru.auth.registerLink}
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  )
}
