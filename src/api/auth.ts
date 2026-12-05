import axios from 'axios'
import { resolveApiBaseUrl, getData, postData, putData, uploadData } from './http'
import type { LoginVO, UserInfo, WechatWebConfig } from './types'

export function loginByPassword(phone: string, password: string): Promise<LoginVO> {
  return postData<LoginVO>('/auth/login/password', { phone, password })
}

export function loginByWechatQr(code: string): Promise<LoginVO> {
  return postData<LoginVO>('/auth/login/wechat-qr', { code })
}

export function getWechatWebConfig(): Promise<WechatWebConfig> {
  return getData<WechatWebConfig>('/auth/wechat-web/config')
}

export function getUserInfo(): Promise<UserInfo> {
  return getData<UserInfo>('/auth/userinfo')
}

export async function logout(token: string): Promise<void> {
  await axios.post(`${resolveApiBaseUrl()}/auth/logout`, null, { headers: { Authorization: `Bearer ${token}` }, timeout: 3000 })
}

export function uploadAvatar(file: File): Promise<UserInfo> {
  return uploadData<UserInfo>('/auth/avatar', file)
}

export function updateWebPassword(data: { oldPassword?: string; newPassword: string; reset?: boolean }): Promise<void> {
  return putData<void>('/auth/password', data)
}
