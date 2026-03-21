import { useState } from 'react'
import { statsApi } from '../api'
import type { BookingStatsRow, BookingStatsTotal, BookingStatsView } from '../api'
import { useStrictSafeEffect } from '../hooks/useStrictSafeEffect'
import { useToast } from '../components/Toast'

const todayISO = () => new Date().toISOString().slice(0, 10)
const monthStartISO = () => {
  const now = new Date()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  return `${now.getFullYear()}-${m}-01`
}

export function BookingStats() {
  const { toast } = useToast()
  const [view, setView] = useState<BookingStatsView>('hotel')
  const [startDate, setStartDate] = useState(monthStartISO)
  const [endDate, setEndDate] = useState(todayISO)
  const [rows, setRows] = useState<BookingStatsRow[]>([])
  const [total, setTotal] = useState<BookingStatsTotal>({ booking_count: 0, rooms: 0, room_nights: 0, amount: 0 })
  const [loading, setLoading] = useState(false)

  useStrictSafeEffect(() => {
    loadStats()
  }, [view, startDate, endDate])

  const loadStats = async () => {
    if (!startDate || !endDate) return
    setLoading(true)
    try {
      const res = await statsApi.getBookingStats({ view, start_date: startDate, end_date: endDate })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const payload = res as any
      setRows(payload.data || [])
      setTotal(payload.total || { booking_count: 0, rooms: 0, room_nights: 0, amount: 0 })
    } catch {
      toast('加载统计失败', 'error')
      setRows([])
      setTotal({ booking_count: 0, rooms: 0, room_nights: 0, amount: 0 })
    } finally {
      setLoading(false)
    }
  }

  const viewLabel: Record<BookingStatsView, string> = { hotel: '酒店视角', group: '团队视角', route: '路线视角' }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:justify-between sm:items-center">
        <h1 className="text-2xl font-bold">订房统计</h1>
        <div className="text-sm text-base-content/70">{viewLabel[view]}</div>
      </div>

      <div className="card bg-base-200">
        <div className="card-body p-4">
          <div className="flex flex-wrap gap-3 items-end">
            <div className="form-control">
              <label className="label"><span className="label-text">统计视角</span></label>
              <select
                className="select select-bordered select-sm"
                value={view}
                onChange={(e) => setView(e.target.value as BookingStatsView)}
              >
                <option value="hotel">酒店</option>
                <option value="group">团队</option>
                <option value="route">路线</option>
              </select>
            </div>
            <div className="form-control">
              <label className="label"><span className="label-text">开始日期</span></label>
              <input type="date" className="input input-bordered input-sm" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div className="form-control">
              <label className="label"><span className="label-text">结束日期</span></label>
              <input type="date" className="input input-bordered input-sm" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="stat bg-base-200 rounded-box">
          <div className="stat-title">预订条数</div>
          <div className="stat-value text-primary text-2xl">{total.booking_count}</div>
        </div>
        <div className="stat bg-base-200 rounded-box">
          <div className="stat-title">房间数</div>
          <div className="stat-value text-secondary text-2xl">{total.rooms}</div>
        </div>
        <div className="stat bg-base-200 rounded-box">
          <div className="stat-title">间夜数</div>
          <div className="stat-value text-accent text-2xl">{total.room_nights}</div>
        </div>
        <div className="stat bg-base-200 rounded-box">
          <div className="stat-title">金额</div>
          <div className="stat-value text-success text-2xl">¥{(total.amount / 100).toFixed(2)}</div>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-10"><span className="loading loading-spinner"></span></div>
      ) : (
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>ID</th>
                <th>名称</th>
                <th>预订条数</th>
                <th>房间数</th>
                <th>间夜数</th>
                <th>金额</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr><td colSpan={6} className="text-center text-base-content/70 py-8">暂无统计数据</td></tr>
              ) : (
                rows.map((row) => (
                  <tr key={`${view}-${row.dimension_id}`}>
                    <td>{row.dimension_id}</td>
                    <td className="font-medium">{row.dimension_name}</td>
                    <td>{row.booking_count}</td>
                    <td>{row.rooms}</td>
                    <td>{row.room_nights}</td>
                    <td>¥{(row.amount / 100).toFixed(2)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
