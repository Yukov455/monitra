import { useState } from 'react'

export function QRCode2FA({
  qrUrl,
  backupCodes,
  onVerify,
}: {
  qrUrl: string
  backupCodes: string[]
  onVerify: (code: string) => Promise<void>
}) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)

  return (
    <div className="space-y-4 rounded-2xl border border-line bg-panel p-6">
      <p className="text-sm text-muted">Отсканируйте QR в приложении TOTP (Google Authenticator, Authy):</p>
      <img
        src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(qrUrl)}`}
        alt="2FA QR"
        className="rounded-lg border"
      />
      <div>
        <p className="mb-2 text-sm font-semibold">Резервные коды (сохраните):</p>
        <ul className="grid grid-cols-2 gap-1 font-mono text-xs">
          {backupCodes.map((c) => (
            <li key={c} className="rounded bg-[var(--cabinet-hover)] px-2 py-1">
              {c}
            </li>
          ))}
        </ul>
      </div>
      <form
        className="flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          try {
            await onVerify(code)
          } finally {
            setBusy(false)
          }
        }}
      >
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Код из приложения"
          className="flex-1 rounded-xl border px-3 py-2 text-sm"
        />
        <button type="submit" disabled={busy} className="rounded-xl bg-ink px-4 py-2 text-sm font-semibold text-white">
          Подтвердить
        </button>
      </form>
    </div>
  )
}
