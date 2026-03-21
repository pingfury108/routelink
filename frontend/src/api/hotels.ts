import { api } from './client'
import type { Hotel, RoomType } from './types'

export interface HotelListParams {
  city?: string
  status?: string
  page?: number
  page_size?: number
}

export interface HotelListResponse {
  data: Hotel[]
  total: number
  page: number
  page_size: number
}

export const hotelsApi = {
  list: (params?: HotelListParams) =>
    api.get<HotelListResponse>('/hotels', params as Record<string, string>),

  get: (id: number) =>
    api.get<Hotel>(`/hotels/${id}`),

  create: (data: Omit<Hotel, 'id' | 'created_at' | 'updated_at'>) =>
    api.post<Hotel>('/hotels', data),

  update: (id: number, data: Partial<Hotel>) =>
    api.put<Hotel>(`/hotels/${id}`, data),

  delete: (id: number) =>
    api.delete<void>(`/hotels/${id}`),

  // 房型
  listRoomTypes: (hotelId: number) =>
    api.get<{ data: RoomType[] }>(`/hotels/${hotelId}/room-types`),

  createRoomType: (hotelId: number, data: Omit<RoomType, 'id' | 'hotel_id'>) =>
    api.post<RoomType>(`/hotels/${hotelId}/room-types`, data),

  updateRoomType: (roomTypeId: number, data: Partial<RoomType>) =>
    api.put<RoomType>(`/hotels/room-types/${roomTypeId}`, data),

  deleteRoomType: (roomTypeId: number) =>
    api.delete<void>(`/hotels/room-types/${roomTypeId}`),
}
