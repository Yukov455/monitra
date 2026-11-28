import { PERMISSION_KEYS, permissionLabels } from '../../lib/permissionsUi'
import type { OrgPermissions } from '../../lib/api'

export function PermissionMatrix({
  value,
  onChange,
  readOnly = false,
}: {
  value: OrgPermissions
  onChange?: (next: OrgPermissions) => void
  readOnly?: boolean
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table className="w-full text-left text-sm">
        <thead className="bg-[var(--cabinet-hover)]">
          <tr>
            <th className="px-3 py-2">Ресурс</th>
            <th className="px-3 py-2">Чтение</th>
            <th className="px-3 py-2">Запись</th>
          </tr>
        </thead>
        <tbody>
          {PERMISSION_KEYS.map((key) => (
            <tr key={key} className="border-t border-line">
              <td className="px-3 py-2 font-medium">{permissionLabels[key] || key}</td>
              {(['read', 'write'] as const).map((action) => (
                <td key={action} className="px-3 py-2">
                  <input
                    type="checkbox"
                    checked={Boolean(value[key]?.[action])}
                    disabled={readOnly}
                    onChange={(e) => {
                      if (!onChange) return
                      onChange({
                        ...value,
                        [key]: { ...value[key], [action]: e.target.checked },
                      })
                    }}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
