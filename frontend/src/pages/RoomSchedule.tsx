import { useMemo, useState } from 'react'
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import interactionPlugin from '@fullcalendar/interaction'
import type { DateClickArg } from '@fullcalendar/interaction'
import zhCnLocale from '@fullcalendar/core/locales/zh-cn'
import type { EventClickArg, EventInput } from '@fullcalendar/core'
import { Link } from 'react-router-dom'
import { roomsApi, type DailyGroupRoomStatus, type DailyHotelNeed } from '../api'
import { useStrictSafeEffect } from '../hooks/useStrictSafeEffect'

const getCurrentMonth = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

const toMonthStart = (month: string) => `${month}-01`

const sumByDay = (dayData: DailyHotelNeed[]) => {
  return dayData.reduce(
    (acc, item) => {
      acc.groups += item.total_groups
      acc.totalRooms += item.total_rooms
      acc.bookedRooms += item.booked_rooms
      acc.pendingRooms += item.pending_rooms
      return acc
    },
    { groups: 0, totalRooms: 0, bookedRooms: 0, pendingRooms: 0 }
  )
}

const statusBadgeMap: Record<string, string> = {
  planned: 'badge-ghost',
  confirmed: 'badge-primary',
  ongoing: 'badge-info',
  completed: 'badge-success',
  cancelled: 'badge-error',
}

const statusLabelMap: Record<string, string> = {
  planned: '计划中',
  confirmed: '已确认',
  ongoing: '进行中',
  completed: '已完成',
  cancelled: '已取消',
}

export function RoomSchedule() {
  const [month, setMonth] = useState(getCurrentMonth)
  const [city, setCity] = useState('')
  const [calendarData, setCalendarData] = useState<Record<string, DailyHotelNeed[]>>({})
  const [loading, setLoading] = useState(false)

  const [showDetailModal, setShowDetailModal] = useState(false)
  const [detailDate, setDetailDate] = useState('')
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const [detailGroups, setDetailGroups] = useState<DailyGroupRoomStatus[]>([])

  useStrictSafeEffect(() => {
    loadCalendar()
  }, [month, city])

  const loadCalendar = async () => {
    setLoading(true)
    try {
      const cityFilter = city.trim()
      const res = await roomsApi.getCalendarView(month, cityFilter || undefined)
      setCalendarData(res.data || {})
    } catch (err) {
      console.error('Failed to load calendar:', err)
    } finally {
      setLoading(false)
    }
  }

  const loadDailyDetails = async (date: string) => {
    setDetailDate(date)
    setShowDetailModal(true)
    setDetailLoading(true)
    setDetailError('')
    try {
      const cityFilter = city.trim()
      const list = await roomsApi.getDailyGroupStatus(date, cityFilter || undefined)
      setDetailGroups(list || [])
    } catch (err) {
      console.error('Failed to load daily group status:', err)
      setDetailError('加载当日调度明细失败，请确认后端已更新并重启服务')
      setDetailGroups([])
    } finally {
      setDetailLoading(false)
    }
  }

  const calendarEvents = useMemo<EventInput[]>(() => {
    return Object.entries(calendarData).flatMap(([date, dayData]) => {
      const summary = sumByDay(dayData)
      if (summary.groups <= 0) return []

      return [
        {
          id: `${date}-summary`,
          date,
          title: `${summary.groups}团 ${summary.totalRooms}间`,
          backgroundColor: summary.pendingRooms > 0 ? '#f59e0b' : '#16a34a',
          borderColor: summary.pendingRooms > 0 ? '#f59e0b' : '#16a34a',
          textColor: '#ffffff',
          extendedProps: { targetDate: date },
        },
        {
          id: `${date}-pending`,
          date,
          title: `已订 ${summary.bookedRooms} / 待订 ${summary.pendingRooms}`,
          backgroundColor: '#1f2937',
          borderColor: '#1f2937',
          textColor: '#ffffff',
          extendedProps: { targetDate: date },
        },
      ]
    })
  }, [calendarData])

  const onDateClick = (arg: DateClickArg) => {
    loadDailyDetails(arg.dateStr)
  }

  const onEventClick = (arg: EventClickArg) => {
    const targetDate = String(arg.event.extendedProps.targetDate || arg.event.startStr).slice(0, 10)
    if (!targetDate) return
    loadDailyDetails(targetDate)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-4">
        <h1 className="text-2xl font-bold">房间调度日历</h1>

        <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
          <input
            type="month"
            className="input input-bordered w-full sm:w-auto"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          />
          <input
            type="text"
            className="input input-bordered w-full sm:w-auto"
            placeholder="筛选城市"
            value={city}
            onChange={(e) => setCity(e.target.value)}
          />
          <button
            className="btn w-full sm:w-auto"
            onClick={() => {
              setMonth(getCurrentMonth())
              setCity('')
            }}
          >
            清除
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><span className="loading loading-spinner"></span></div>
      ) : (
        <div className="card bg-base-200">
          <div className="card-body">
            <FullCalendar
              key={month}
              plugins={[dayGridPlugin, interactionPlugin]}
              locale={zhCnLocale}
              initialView="dayGridMonth"
              initialDate={toMonthStart(month)}
              headerToolbar={false}
              fixedWeekCount={false}
              height="auto"
              dayCellContent={(arg) => arg.dayNumberText.replace(/日$/, '')}
              dayMaxEventRows={3}
              events={calendarEvents}
              dateClick={onDateClick}
              eventClick={onEventClick}
            />
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-4 text-sm">
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 rounded" style={{ backgroundColor: '#16a34a' }}></div>
          <span>无待订房间</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 rounded" style={{ backgroundColor: '#f59e0b' }}></div>
          <span>存在待订房间</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 rounded" style={{ backgroundColor: '#1f2937' }}></div>
          <span>当日预订进度</span>
        </div>
      </div>

      {showDetailModal && (
        <div className="modal modal-open">
          <div className="modal-box w-11/12 max-w-5xl">
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-between sm:items-center">
              <h3 className="font-bold text-lg">{detailDate} 调度明细</h3>
              <button className="btn btn-sm" onClick={() => setShowDetailModal(false)}>关闭</button>
            </div>

            {detailLoading ? (
              <div className="flex justify-center py-8"><span className="loading loading-spinner"></span></div>
            ) : detailError ? (
              <div className="alert alert-error mt-4">{detailError}</div>
            ) : detailGroups.length === 0 ? (
              <div className="alert mt-4">当日暂无团队房间需求</div>
            ) : (
              <div className="space-y-4 mt-4 max-h-[70vh] overflow-y-auto">
                {detailGroups.map((group) => (
                  <div key={group.id} className="card bg-base-100 border border-base-300">
                    <div className="card-body p-4 gap-3">
                      <div className="flex flex-wrap justify-between items-center gap-2">
                        <div>
                          <div className="font-semibold">{group.group_code}</div>
                          <div className="text-xs text-base-content/70">
                            路线：{group.route?.name || '-'} · 出发：{group.start_date}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`badge whitespace-nowrap ${statusBadgeMap[group.status] || 'badge-ghost'}`}>
                            {statusLabelMap[group.status] || group.status}
                          </span>
                          <span className="badge badge-outline whitespace-nowrap">总需 {group.total_rooms}</span>
                          <span className="badge badge-success badge-outline whitespace-nowrap">已订 {group.booked_rooms}</span>
                          <span className={`badge badge-outline whitespace-nowrap ${group.pending_rooms > 0 ? 'badge-warning' : ''}`}>
                            待订 {group.pending_rooms}
                          </span>
                          <Link to={`/tour-groups/${group.id}`} className="btn btn-xs btn-primary btn-outline">
                            打开团队
                          </Link>
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="table table-sm">
                          <thead>
                            <tr>
                              <th>城市</th>
                              <th>入住日期</th>
                              <th>需求</th>
                              <th>已订</th>
                              <th>待订</th>
                              <th>预订信息</th>
                            </tr>
                          </thead>
                          <tbody>
                            {group.requirements.map((req) => {
                              const bookedRooms = (req.bookings || []).reduce((sum, booking) => {
                                if (booking.status === 'cancelled') return sum
                                return sum + booking.room_count
                              }, 0)
                              const pendingRooms = Math.max(0, req.room_count - bookedRooms)

                              return (
                                <tr key={req.id}>
                                  <td>{req.waypoint?.city || '-'}</td>
                                  <td>{req.stay_date}</td>
                                  <td>{req.room_count}</td>
                                  <td>{bookedRooms}</td>
                                  <td className={pendingRooms > 0 ? 'text-warning font-medium' : ''}>{pendingRooms}</td>
                                  <td className="text-xs">
                                    {(req.bookings || []).length === 0
                                      ? '-'
                                      : req.bookings
                                        .filter((booking) => booking.status !== 'cancelled')
                                        .map((booking) => {
                                          const roomType = booking.room_type?.name || '房型'
                                          const hotelName = booking.hotel?.name || `酒店#${booking.hotel_id}`
                                          return `${hotelName}(${booking.room_count}${roomType})`
                                        })
                                        .join(' / ')}
                                  </td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="modal-backdrop" onClick={() => setShowDetailModal(false)}></div>
        </div>
      )}
    </div>
  )
}
