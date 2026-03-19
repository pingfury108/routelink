import { api } from './client'
import type { TourGroup, RoomRequirement } from './types'

export interface TourGroupListParams {
  status?: string
  route_id?: number
  coordinator_id?: number
  page?: number
  page_size?: number
}

export interface TourGroupListResponse {
  data: TourGroup[]
  total: number
  page: number
  page_size: number
}

export const tourGroupsApi = {
  list: (params?: TourGroupListParams) =>
    api.get<TourGroupListResponse>('/tour-groups', params as Record<string, string>),

  get: async (id: number): Promise<TourGroup> => {
    const res = await api.get<TourGroup>(`/tour-groups/${id}`)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return ((res as any).data ?? res) as TourGroup
  },

  create: (data: Omit<TourGroup, 'id' | 'created_at' | 'updated_at' | 'end_date'>) =>
    api.post<TourGroup>('/tour-groups', data),

  update: (id: number, data: Partial<TourGroup>) =>
    api.put<TourGroup>(`/tour-groups/${id}`, data),

  updateStatus: (id: number, status: TourGroup['status']) =>
    api.put<void>(`/tour-groups/${id}/status`, { status }),

  delete: (id: number) =>
    api.delete<void>(`/tour-groups/${id}`),

  // 房间需求
  getRoomRequirements: async (groupId: number): Promise<RoomRequirement[]> => {
    const res = await api.get<RoomRequirement[]>(`/tour-groups/${groupId}/room-requirements`)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return ((res as any).data ?? res) as RoomRequirement[]
  },

  updateRoomRequirement: (reqId: number, data: { room_type_need?: string; room_count?: number; remark?: string }) =>
    api.put<void>(`/tour-groups/room-requirements/${reqId}`, data),
}
