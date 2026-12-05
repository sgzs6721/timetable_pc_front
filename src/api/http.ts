import axios from 'axios'
import { clearAuthentication, getOrgId, getToken, rememberLoginRedirect } from '../session'
import { isMaintenanceResponse, redirectToMaintenance } from '../maintenance'
import type { ApiResult } from './types'

const ONLINE_API_BASE_URL = 'https://timetable.thundernet.cn/api'

function localApiBaseUrl(): string {
  const configured = import.meta.env.VITE_LOCAL_API_BASE_URL
  if (configured) return configured
  return '/api'
}

export function resolveApiBaseUrl(): string {
  // 开发环境通过 Vite 同源代理访问后端，避免回环地址与端口差异触发 CORS。
  if (import.meta.env.DEV) {
    return localApiBaseUrl()
  }
  const { hostname } = window.location
  if (hostname === 'worktable.thundernet.cn') {
    return ONLINE_API_BASE_URL
  }
  return import.meta.env.VITE_API_BASE_URL || ONLINE_API_BASE_URL
}

export function resolveApiAssetUrl(value: string): string {
  const source = String(value || '').trim()
  const avatar = source.match(/(?:^|\/)(files\/avatars\/[^?#]+(?:[?#].*)?)$/i)
  if (avatar && !/^(?:data:|blob:)/i.test(source)) return `${resolveApiBaseUrl().replace(/\/+$/, '')}/${avatar[1]}`
  if (!source || /^(?:https?:|data:|blob:)/i.test(source)) return source
  const root = resolveApiBaseUrl().replace(/\/+$/, '')
  return `${root}${source.startsWith('/') ? '' : '/'}${source}`
}

const http = axios.create({
  baseURL: resolveApiBaseUrl(),
  timeout: 20000,
})

function expireAccountSession(authorization: unknown): void {
  const token = getToken()
  if ((authorization || '') !== (token ? `Bearer ${token}` : '')) return
  const { pathname, search, hash } = window.location
  const shouldNavigate = !pathname.startsWith('/login')
  const returnTarget = `${pathname}${search}${hash}`
  clearAuthentication()
  if (shouldNavigate) {
    rememberLoginRedirect(returnTarget)
    window.location.assign('/login')
  }
}

http.interceptors.request.use((config) => {
  const token = getToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  const orgId = getOrgId()
  if (orgId) {
    config.headers['X-Org-Id'] = orgId
  }
  return config
})

http.interceptors.response.use(
  (response) => {
    const body = response.data as ApiResult<unknown>
    if (isMaintenanceResponse(response.status, body)) {
      redirectToMaintenance(body)
      return Promise.reject(new Error('系统正在维护'))
    }
    if (body && typeof body.code === 'number' && body.code !== 200) {
      if (body.code === 401) {
        expireAccountSession(response.config.headers.Authorization)
      }
      return Promise.reject(new Error(body.message || '请求失败'))
    }
    return response
  },
  (error) => {
    if (isMaintenanceResponse(error?.response?.status, error?.response?.data)) {
      redirectToMaintenance(error.response.data)
      return Promise.reject(new Error('系统正在维护'))
    }
    const message = error?.response?.data?.message || error?.message || '网络异常'
    if (error?.response?.status === 401) {
      expireAccountSession(error.config?.headers?.Authorization)
    }
    return Promise.reject(new Error(message))
  },
)

export async function getData<T>(url: string, params?: Record<string, unknown>): Promise<T> {
  const response = await http.get<ApiResult<T>>(url, { params })
  return response.data.data
}

export async function postData<T>(url: string, data?: unknown): Promise<T> {
  const response = await http.post<ApiResult<T>>(url, data)
  return response.data.data
}

export async function putData<T>(url: string, data?: unknown): Promise<T> {
  const response = await http.put<ApiResult<T>>(url, data)
  return response.data.data
}

export async function deleteData<T>(url: string, params?: Record<string, unknown>): Promise<T> {
  const response = await http.delete<ApiResult<T>>(url, { params })
  return response.data.data
}

export async function uploadData<T>(url: string, file: File): Promise<T> {
  const form = new FormData()
  form.append('file', file)
  const response = await http.post<ApiResult<T>>(url, form)
  return response.data.data
}

export async function downloadData(url: string, params?: Record<string, unknown>): Promise<{ blob: Blob; filename: string }> {
  const response = await http.get<Blob>(url, { params, responseType: 'blob' })
  const contentType = String(response.headers['content-type'] || '')
  if (contentType.includes('application/json')) {
    const payload = JSON.parse(await response.data.text()) as ApiResult<unknown>
    throw new Error(payload.message || '下载失败')
  }
  const disposition = String(response.headers['content-disposition'] || '')
  const encoded = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1]
  const plain = disposition.match(/filename="?([^";]+)"?/i)?.[1]
  return {
    blob: response.data,
    filename: encoded ? decodeURIComponent(encoded) : (plain || 'download.xlsx'),
  }
}

export async function getDataWithHeaders<T>(url: string, params: Record<string, unknown> | undefined, headers: Record<string, string>): Promise<T> {
  const response = await http.get<ApiResult<T>>(url, { params, headers })
  return response.data.data
}

export async function postDataWithHeaders<T>(url: string, data: unknown, headers: Record<string, string>): Promise<T> {
  const response = await http.post<ApiResult<T>>(url, data, { headers })
  return response.data.data
}
