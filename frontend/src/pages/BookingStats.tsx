import { useState } from 'react'
import { statsApi, roomsApi } from '../api'
import type { BookingStatsRow, RoomBooking } from '../api'
import { useStrictSafeEffect } from '../hooks/useStrictSafeEffect'
import { useToast } from '../components/Toast'

const todayISO = () => new Date().toISOString().slice(0, 10)
const monthStartISO = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`
}
const lastMonthRange = () => {
  const now = new Date()
  const y = now.getFullYear()
  const m = now.getMonth() // 0-based, so this is last month's index
  const start = `${m === 0 ? y - 1 : y}-${String(m === 0 ? 12 : m).padStart(2, '0')}-01`
  const lastDay = new Date(y, m, 0)
  return {
    start,
    end: `${lastDay.getFullYear()}-${String(lastDay.getMonth() + 1).padStart(2, '0')}-${String(lastDay.getDate()).padStart(2, '0')}`,
  }
}

const isoDate = (d: Date) => d.toISOString().slice(0, 10)

const thisQuarterRange = () => {
  const now = new Date()
  const q = Math.floor(now.getMonth() / 3)
  return { start: isoDate(new Date(now.getFullYear(), q * 3, 1)), end: todayISO() }
}

const lastQuarterRange = () => {
  const now = new Date()
  const q = Math.floor(now.getMonth() / 3)
  const y = now.getFullYear()
  const lq = q === 0 ? 3 : q - 1
  const ly = q === 0 ? y - 1 : y
  const end = new Date(ly, lq * 3 + 3, 0)
  return { start: isoDate(new Date(ly, lq * 3, 1)), end: isoDate(end) }
}

const thisYearRange = () => {
  const y = new Date().getFullYear()
  return { start: `${y}-01-01`, end: todayISO() }
}

const lastYearRange = () => {
  const y = new Date().getFullYear() - 1
  return { start: `${y}-01-01`, end: `${y}-12-31` }
}

const fmt = (fen: number) =>
  `¥${(fen / 100).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export function BookingStats() {
  const { toast } = useToast()
  const [startDate, setStartDate] = useState(monthStartISO)
  const [endDate, setEndDate] = useState(todayISO)
  const [loading, setLoading] = useState(false)

  const [total, setTotal] = useState({ booking_count: 0, rooms: 0, room_nights: 0, amount: 0 })
  const [byHotel, setByHotel] = useState<BookingStatsRow[]>([])
  const [byGroup, setByGroup] = useState<BookingStatsRow[]>([])
  const [byRoute, setByRoute] = useState<BookingStatsRow[]>([])
  const [bookings, setBookings] = useState<RoomBooking[]>([])

  useStrictSafeEffect(() => {
    loadStats()
  }, [startDate, endDate])

  const loadStats = async () => {
    if (!startDate || !endDate) return
    setLoading(true)
    try {
      const [hotelRes, groupRes, routeRes, bookingList] = await Promise.all([
        statsApi.getBookingStats({ view: 'hotel', start_date: startDate, end_date: endDate }),
        statsApi.getBookingStats({ view: 'group', start_date: startDate, end_date: endDate }),
        statsApi.getBookingStats({ view: 'route', start_date: startDate, end_date: endDate }),
        roomsApi.listBookingsByDateRange(startDate, endDate),
      ])
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const hp = hotelRes as any
      setByHotel(hp.data || [])
      setTotal(hp.total || { booking_count: 0, rooms: 0, room_nights: 0, amount: 0 })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setByGroup(((groupRes as any).data) || [])
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setByRoute(((routeRes as any).data) || [])
      setBookings(bookingList)
    } catch {
      toast('加载统计失败', 'error')
    } finally {
      setLoading(false)
    }
  }

  const setLastMonth = () => {
    const { start, end } = lastMonthRange()
    setStartDate(start)
    setEndDate(end)
  }

  const setThisMonth = () => {
    setStartDate(monthStartISO())
    setEndDate(todayISO())
  }

  const setRange = (r: { start: string; end: string }) => {
    setStartDate(r.start)
    setEndDate(r.end)
  }

  const DimensionList = ({ rows, label }: { rows: BookingStatsRow[]; label: string }) => (
    <div className="bg-base-200 rounded-box p-4">
      <div className="font-semibold mb-3">{label}</div>
      {rows.length === 0 ? (
        <div className="text-sm text-base-content/50 py-4 text-center">暂无数据</div>
      ) : (
        <div className="space-y-1">
          {rows.map((row) => (
            <div key={row.dimension_id} className="flex justify-between items-center text-sm py-1 border-b border-base-300 last:border-0">
              <span className="truncate flex-1 mr-2">{row.dimension_name}</span>
              <span className="font-medium tabular-nums whitespace-nowrap">{row.rooms} 间</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">订房统计</h1>

      {/* 筛选 */}
      <div className="card bg-base-200">
        <div className="card-body p-4">
          <div className="flex flex-wrap gap-2 items-center">
            <input type="date" className="input input-bordered input-sm" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            <span className="text-base-content/50 text-sm">—</span>
            <input type="date" className="input input-bordered input-sm" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            <button className="btn btn-sm btn-outline" onClick={setThisMonth}>本月</button>
            <button className="btn btn-sm btn-outline" onClick={setLastMonth}>上月</button>
            <button className="btn btn-sm btn-outline" onClick={() => setRange(thisQuarterRange())}>本季度</button>
            <button className="btn btn-sm btn-outline" onClick={() => setRange(lastQuarterRange())}>上季度</button>
            <button className="btn btn-sm btn-outline" onClick={() => setRange(thisYearRange())}>本年</button>
            <button className="btn btn-sm btn-outline" onClick={() => setRange(lastYearRange())}>上年</button>
          </div>
        </div>
      </div>

      {/* 汇总 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="stat bg-base-200 rounded-box">
          <div className="stat-title">记录数</div>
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
          <div className="stat-value text-success text-xl">{fmt(total.amount)}</div>
        </div>
      </div>

      {/* 三维度 */}
      {loading ? (
        <div className="flex justify-center py-10"><span className="loading loading-spinner"></span></div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <DimensionList rows={byHotel} label="按酒店" />
            <DimensionList rows={byGroup} label="按团队" />
            <DimensionList rows={byRoute} label="按路线" />
          </div>

          {/* 记录列表 */}
          <div className="overflow-x-auto">
            <table className="table table-sm">
              <thead>
                <tr>
                  <th>入住日期</th>
                  <th>退房日期</th>
                  <th>团号</th>
                  <th>酒店</th>
                  <th>房型</th>
                  <th>间数</th>
                  <th>单价/晚</th>
                  <th>小计</th>
                  <th>备注</th>
                </tr>
              </thead>
              <tbody>
                {bookings.length === 0 ? (
                  <tr><td colSpan={9} className="text-center text-base-content/50 py-8">暂无记录</td></tr>
                ) : (
                  bookings.map((b) => (
                    <tr key={b.id}>
                      <td className="whitespace-nowrap">{String(b.check_in_date).slice(0, 10)}</td>
                      <td className="whitespace-nowrap">{String(b.check_out_date).slice(0, 10)}</td>
                      <td>{b.room_requirement?.tour_group?.group_code || '-'}</td>
                      <td>{b.hotel?.name || '-'}</td>
                      <td>{b.room_type?.name || '-'}</td>
                      <td>{b.room_count}</td>
                      <td className="whitespace-nowrap">¥{(b.price_per_night / 100).toFixed(2)}</td>
                      <td className="whitespace-nowrap">¥{(b.total_price / 100).toFixed(2)}</td>
                      <td className="text-base-content/60">{b.remark || '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
