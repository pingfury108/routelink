// API 客户端
const API_BASE = '/api'

export interface ApiResponse<T> {
  data?: T
  error?: string
  total?: number
  page?: number
  page_size?: number
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  params?: Record<string, string>
): Promise<ApiResponse<T>> {
  const url = new URL(API_BASE + path, window.location.origin)
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value) url.searchParams.set(key, value)
    })
  }

  const adminKey = localStorage.getItem('admin-key') || ''

  const options: RequestInit = {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Admin-Key': adminKey,
    },
  }

  if (body) {
    options.body = JSON.stringify(body)
  }

  const response = await fetch(url.toString(), options)
  const data = await response.json()

  if (!response.ok) {
    throw new Error(data.error || 'Request failed')
  }

  return data
}

export const api = {
  get: <T>(path: string, params?: Record<string, string>) =>
    request<T>('GET', path, undefined, params),

  post: <T>(path: string, body: unknown) =>
    request<T>('POST', path, body),

  put: <T>(path: string, body: unknown) =>
    request<T>('PUT', path, body),

  delete: <T>(path: string) =>
    request<T>('DELETE', path),
}
