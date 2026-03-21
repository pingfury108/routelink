import { useState } from 'react'
import { exportToExcel, type ExportSheet, SHEET_LABELS } from '../utils/exportExcel'

const ALL_SHEETS: ExportSheet[] = ['hotels', 'room_types', 'coordinators', 'routes', 'waypoints', 'tour_groups', 'bookings']

interface ExportModalProps {
  onClose: () => void
}

export function ExportModal({ onClose }: ExportModalProps) {
  const [selected, setSelected] = useState<Set<ExportSheet>>(new Set(ALL_SHEETS))
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const toggle = (sheet: ExportSheet) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(sheet)) next.delete(sheet)
      else next.add(sheet)
      return next
    })
  }

  const handleExport = async () => {
    if (selected.size === 0) return
    setLoading(true)
    setError('')
    try {
      await exportToExcel(Array.from(selected))
      onClose()
    } catch (e) {
      setError('导出失败，请重试')
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="modal modal-open">
      <div className="modal-box w-11/12 max-w-sm">
        <h3 className="font-bold text-lg">导出数据</h3>
        <div className="space-y-2 mt-4">
          {ALL_SHEETS.map((sheet) => (
            <label key={sheet} className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                className="checkbox checkbox-sm"
                checked={selected.has(sheet)}
                onChange={() => toggle(sheet)}
              />
              <span>{SHEET_LABELS[sheet]}</span>
            </label>
          ))}
        </div>
        {error && <p className="text-error text-sm mt-3">{error}</p>}
        <div className="modal-action">
          <button className="btn btn-sm" onClick={onClose} disabled={loading}>取消</button>
          <button
            className="btn btn-sm btn-primary"
            onClick={handleExport}
            disabled={loading || selected.size === 0}
          >
            {loading ? <span className="loading loading-spinner loading-xs"></span> : null}
            导出 Excel
          </button>
        </div>
      </div>
      <div className="modal-backdrop" onClick={onClose}></div>
    </div>
  )
}
