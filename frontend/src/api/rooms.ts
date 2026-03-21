import { api } from './client'
import type { AvailableHotel, DailyGroupRoomStatus, DailyHotelNeed, DayGroupInfo, RoomBooking } from './types'

export const roomsApi = {
  // 日历视图
  getDailyNeeds: (date: string, city?: string) =>
    api.get<{ data: DailyHotelNeed[] }>('/rooms/daily-needs', { date, ...(city && { city }) }),

  getCalendarView: (month: string, city?: string) =>
    api.get<Record<string, DailyHotelNeed[]>>(`/rooms/calendar`, { month, ...(city && { city }) }),

  getCalendarGroups: async (month: string, city?: string): Promise<Record<string, DayGroupInfo[]>> => {
    const res = await api.get<Record<string, DayGroupInfo[]>>('/rooms/calendar-groups', { month, ...(city && { city }) })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return ((res as any).data ?? res) as Record<string, DayGroupInfo[]>
  },

  getDailyGroupStatus: async (date: string, city?: string): Promise<DailyGroupRoomStatus[]> => {
    const res = await api.get<DailyGroupRoomStatus[]>('/rooms/daily-group-status', { date, ...(city && { city }) })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return ((res as any).data ?? res) as DailyGroupRoomStatus[]
  },

  getAvailableHotels: async (date: string, city: string): Promise<AvailableHotel[]> => {
    const res = await api.get<AvailableHotel[]>('/rooms/available-hotels', { date, city })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return ((res as any).data ?? res) as AvailableHotel[]
  },

  // 预订
  listBookings: (params?: { hotel_id?: number; group_id?: number; date?: string }) =>
    api.get<{ data: RoomBooking[] }>('/rooms/bookings', params as Record<string, string>),

  listBookingsByDateRange: async (startDate: string, endDate: string): Promise<RoomBooking[]> => {
    const res = await api.get<{ data: RoomBooking[] }>('/rooms/bookings-by-date', { start_date: startDate, end_date: endDate })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return ((res as any).data ?? []) as RoomBooking[]
  },

  getBooking: (id: number) =>
    api.get<RoomBooking>(`/rooms/bookings/${id}`),

  createBooking: (data: Omit<RoomBooking, 'id' | 'created_at' | 'updated_at' | 'total_price'>) =>
    api.post<RoomBooking>('/rooms/bookings', data),

  updateBooking: (id: number, data: Partial<RoomBooking>) =>
    api.put<RoomBooking>(`/rooms/bookings/${id}`, data),

  cancelBooking: (id: number) =>
    api.delete<void>(`/rooms/bookings/${id}`),
}
