import { api } from './client'
import type { FormAssistParseRequest, FormAssistParseResponse } from './types'

export const aiApi = {
  parseForm: async (data: FormAssistParseRequest): Promise<FormAssistParseResponse> => {
    const res = await api.post<FormAssistParseResponse>('/ai/form-assist/parse', data)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return ((res as any).data ?? res) as FormAssistParseResponse
  },
}
