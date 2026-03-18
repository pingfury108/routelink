import { api } from './client'
import type { Route, Waypoint } from './types'

export interface RouteListParams {
  status?: string
  page?: number
  page_size?: number
}

export interface RouteListResponse {
  data: Route[]
  total: number
  page: number
  page_size: number
}

export const routesApi = {
  list: (params?: RouteListParams) =>
    api.get<RouteListResponse>('/routes', params as Record<string, string>),

  get: (id: number) =>
    api.get<Route>(`/routes/${id}`),

  create: (data: { name: string; description?: string; waypoints: Waypoint[] }) =>
    api.post<Route>('/routes', data),

  update: (id: number, data: Partial<Route>) =>
    api.put<Route>(`/routes/${id}`, data),

  delete: (id: number) =>
    api.delete<void>(`/routes/${id}`),

  updateWaypoints: (id: number, waypoints: Waypoint[]) =>
    api.put<void>(`/routes/${id}/waypoints`, waypoints),
}
