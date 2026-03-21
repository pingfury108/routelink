import { api } from './client'
import type { BookingStatsRow, BookingStatsTotal, BookingStatsView } from './types'

export interface BookingStatsParams {
  view: BookingStatsView
  start_date: string
  end_date: string
  status?: string
  hotel_id?: number
  group_id?: number
  route_id?: number
}

export interface BookingStatsResponse {
  data: BookingStatsRow[]
  total: BookingStatsTotal
}

export const statsApi = {
  getBookingStats: (params: BookingStatsParams) =>
    api.get<BookingStatsResponse>('/stats/bookings', {
      view: params.view,
      start_date: params.start_date,
      end_date: params.end_date,
      ...(params.status ? { status: params.status } : {}),
      ...(params.hotel_id ? { hotel_id: String(params.hotel_id) } : {}),
      ...(params.group_id ? { group_id: String(params.group_id) } : {}),
      ...(params.route_id ? { route_id: String(params.route_id) } : {}),
    }),
}
