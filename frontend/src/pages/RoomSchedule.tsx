import { useState } from 'react'
import { roomsApi, type DailyHotelNeed } from '../api'
import { useStrictSafeEffect } from '../hooks/useStrictSafeEffect'

export function RoomSchedule() {
  const [month, setMonth] = useState(() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  })
  const [city, setCity] = useState('')
  const [calendarData, setCalendarData] = useState<Record<string, DailyHotelNeed[]>>({})
  const [loading, setLoading] = useState(false)

  useStrictSafeEffect(() => {
    loadCalendar()
  }, [month, city])

  const loadCalendar = async () => {
    setLoading(true)
    try {
      const res = await roomsApi.getCalendarView(month, city || undefined)
      setCalendarData(res.data || {})
    } catch (err) {
      console.error('Failed to load calendar:', err)
    } finally {
      setLoading(false)
    }
  }

  // 生成日历网格
  const generateCalendar = () => {
    const [year, monthNum] = month.split('-').map(Number)
    const firstDay = new Date(year, monthNum - 1, 1)
    const lastDay = new Date(year, monthNum, 0)
    const daysInMonth = lastDay.getDate()
    const startDayOfWeek = firstDay.getDay()

    const days: (number | null)[] = []
    for (let i = 0; i < startDayOfWeek; i++) {
      days.push(null)
    }
    for (let i = 1; i <= daysInMonth; i++) {
      days.push(i)
    }
    return days
  }

  const days = generateCalendar()
  const weekDays = ['日', '一', '二', '三', '四', '五', '六']

  const getDayData = (day: number): DailyHotelNeed[] => {
    const dateStr = `${month}-${String(day).padStart(2, '0')}`
    return calendarData[dateStr] || []
  }

  const getTotalRooms = (dayData: DailyHotelNeed[]) => {
    return dayData.reduce((sum, d) => sum + d.total_rooms, 0)
  }

  const getBookedRooms = (dayData: DailyHotelNeed[]) => {
    return dayData.reduce((sum, d) => sum + d.booked_rooms, 0)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-4">
        <h1 className="text-2xl font-bold">房间调度日历</h1>

        <div className="flex gap-2">
          <input
            type="month"
            className="input input-bordered"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          />
          <input
            type="text"
            className="input input-bordered"
            placeholder="筛选城市"
            value={city}
            onChange={(e) => setCity(e.target.value)}
          />
          <button className="btn" onClick={() => { setMonth(''); setCity('') }}>清除</button>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><span className="loading loading-spinner"></span></div>
      ) : (
        <div className="card bg-base-200">
          <div className="card-body">
            <div className="grid grid-cols-7 gap-1 text-center mb-2">
              {weekDays.map((d) => (
                <div key={d} className="font-bold py-2">{d}</div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {days.map((day, idx) => {
                if (day === null) {
                  return <div key={`empty-${idx}`} className="min-h-24 bg-base-100/50 rounded"></div>
                }

                const dayData = getDayData(day)
                const totalRooms = getTotalRooms(dayData)
                const bookedRooms = getBookedRooms(dayData)
                const pendingRooms = totalRooms - bookedRooms
                const hasData = dayData.length > 0

                return (
                  <div
                    key={day}
                    className={`min-h-24 p-2 rounded border ${
                      hasData
                        ? pendingRooms > 0
                          ? 'bg-warning/10 border-warning/30'
                          : 'bg-success/10 border-success/30'
                        : 'bg-base-100 border-base-300'
                    }`}
                  >
                    <div className="text-sm font-medium mb-1">{day}</div>
                    {hasData && (
                      <div className="space-y-1">
                        <div className="text-xs">
                          <span className="font-medium">{dayData.length}</span> 个团
                        </div>
                        <div className="text-xs">
                          <span className="font-medium">{totalRooms}</span> 间房
                        </div>
                        <div className="text-xs">
                          <span className="text-success">{bookedRooms}</span>/
                          <span className={pendingRooms > 0 ? 'text-warning' : ''}>{pendingRooms}</span>
                        </div>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {dayData.slice(0, 2).map((d, i) => (
                            <span key={i} className="badge badge-xs badge-ghost">{d.city}</span>
                          ))}
                          {dayData.length > 2 && (
                            <span className="badge badge-xs badge-ghost">+{dayData.length - 2}</span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* 图例 */}
      <div className="flex gap-4 text-sm">
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 bg-success/10 border border-success/30 rounded"></div>
          <span>已预订完成</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 bg-warning/10 border border-warning/30 rounded"></div>
          <span>有待预订</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 bg-base-100 border border-base-300 rounded"></div>
          <span>无需求</span>
        </div>
      </div>
    </div>
  )
}
