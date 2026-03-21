import { api } from './client'
import type { Coordinator } from './types'

export const coordinatorsApi = {
  list: () =>
    api.get<{ data: Coordinator[] }>('/coordinators'),

  create: (data: Omit<Coordinator, 'id'>) =>
    api.post<Coordinator>('/coordinators', data),

  update: (id: number, data: Partial<Coordinator>) =>
    api.put<Coordinator>(`/coordinators/${id}`, data),

  delete: (id: number) =>
    api.delete<void>(`/coordinators/${id}`),
}
