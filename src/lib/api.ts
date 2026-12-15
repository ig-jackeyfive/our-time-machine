import { validatePhoto, PHOTO_TOO_LARGE } from './validate-photo'
export interface Person { id: string; name: string; avatarUrl: string | null }
export interface Room { id: string; name: string; members: Person[] }
export interface Photo { id: string; url: string; thumbnail: string; width: number; height: number; originalPreserved: boolean; byteSize: number | null }
export interface Comment { id: string; content: string; createdAt: string; author: Person }
export interface PostLocation { name: string; address: string }
export interface Post { id: string; seq: number; content: string; happenedOn: string; createdAt: string; author: Person; images: Photo[]; likes: Person[]; comments: Comment[]; location?: PostLocation | null }
export interface Session { token?: string; user: Person; room: Room | null }
export interface Feed { posts: Post[]; next: number | null; stats: { posts: number; photos: number } }
export const API_BASE = (import.meta.env.VITE_API_BASE || 'http://127.0.0.1:8787').replace(/\/$/, '')
export const devLoginEnabled = import.meta.env.DEV
const TOKEN_KEY = 'time-machine-session-v1'
export const token = () => String(uni.getStorageSync(TOKEN_KEY) || '')
export const saveToken = (value: string) => value ? uni.setStorageSync(TOKEN_KEY, value) : uni.removeStorageSync(TOKEN_KEY)
export class ApiError extends Error { constructor(message: string, public status: number) { super(message) } }
export function request<T>(path: string, method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET', data?: unknown): Promise<T> {
  return new Promise((resolve, reject) => uni.request({
    url: `${API_BASE}/api${path}`, method, data: (data ?? (method === 'GET' ? undefined : {})) as any, timeout: 15000,
    header: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json', ...(devLoginEnabled ? { 'X-Dev-Key': import.meta.env.VITE_DEV_KEY || 'local-preview-only' } : {}) },
    success(res) {
      if (res.statusCode >= 200 && res.statusCode < 300) resolve(res.data as T)
      else { if (res.statusCode === 401) saveToken(''); reject(new ApiError((res.data as { message?: string })?.message || '请求未完成', res.statusCode)) }
    },
    fail: () => reject(new ApiError('暂时连接不上，请检查网络后重试', 0)),
  }))
}
export async function upload(filePath: string, size?: number, onProgress?: (percent: number) => void): Promise<Photo> {
  await validatePhoto(filePath, size)
  return await new Promise<Photo>((resolve, reject) => {
  const task = uni.uploadFile({
    url: `${API_BASE}/api/media`, filePath, name: 'file', timeout: 600000,
    header: { Authorization: `Bearer ${token()}` },
    success(res) {
      // Reverse proxies may return HTML for 413, so handle it before JSON parsing.
      if (res.statusCode === 413) { reject(new ApiError(PHOTO_TOO_LARGE, 413)); return }
      try {
        const data = JSON.parse(res.data)
        if (res.statusCode >= 200 && res.statusCode < 300) resolve(data)
        else { if (res.statusCode === 401) saveToken(''); reject(new ApiError(data.message || '照片上传失败', res.statusCode)) }
      } catch { reject(new Error('照片上传失败，请重试')) }
    }, fail: () => reject(new Error('照片上传中断，请重试')),
  })
  task.onProgressUpdate(event => onProgress?.(event.progress))
  })
}
export async function uploadAvatar(filePath: string, size?: number): Promise<Person> {
  await validatePhoto(filePath, size)
  return new Promise((resolve, reject) => uni.uploadFile({
    url: `${API_BASE}/api/me/avatar`, filePath, name: 'file', timeout: 600000,
    header: { Authorization: `Bearer ${token()}` },
    success(res) {
      if (res.statusCode === 413) { reject(new ApiError(PHOTO_TOO_LARGE, 413)); return }
      try {
        const data = JSON.parse(res.data)
        if (res.statusCode >= 200 && res.statusCode < 300) resolve(data)
        else { if (res.statusCode === 401) saveToken(''); reject(new ApiError(data.message || '头像保存失败', res.statusCode)) }
      } catch { reject(new Error('头像保存失败，请重试')) }
    },
    fail: () => reject(new Error('头像上传中断，请重试')),
  }))
}
export const clientId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
export const localDate = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` }
