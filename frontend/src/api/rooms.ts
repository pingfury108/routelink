import { api } from './client'
import type { DailyHotelNeed, RoomBooking } from './types'

export const roomsApi = {
  // 日历视图
  getDailyNeeds: (date: string, city?: string) =>
    api.get<{ data: DailyHotelNeed[] }>('/rooms/daily-needs', { date, ...(city && { city }) }),

  getCalendarView: (month: string, city?: string) =>
    api.get<Record<string, DailyHotelNeed[]>>(`/rooms/calendar`, { month, ...(city && { city }) }),

  getAvailableHotels: (date: string, city: string) =>
    api.get<{ data: { id: number; name: string; room_types: { id: number; name: string; price: number }[] }[] }>(
      '/rooms/available-hotels',
      { date, city }
    ),

  // 预订
  listBookings: (params?: { hotel_id?: number; group_id?: number; date?: string }) =>
    api.get<{ data: RoomBooking[] }>('/rooms/bookings', params as Record<string, string>),

  getBooking: (id: number) =>
    api.get<RoomBooking>(`/rooms/bookings/${id}`),

  createBooking: (data: Omit<RoomBooking, 'id' | 'created_at' | 'updated_at' | 'total_price'>) =>
    api.post<RoomBooking>('/rooms/bookings', data),

  updateBooking: (id: number, data: Partial<RoomBooking>) =>
    api.put<RoomBooking>(`/rooms/bookings/${id}`, data),

  cancelBooking: (id: number) =>
    api.delete<void>(`/rooms/bookings/${id}`),
}
