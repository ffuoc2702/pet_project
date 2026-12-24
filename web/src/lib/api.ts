import createClient from 'openapi-fetch'
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'
import type { components, paths } from './api-schema'
import { refreshSession, restoreSession, useSession } from './session'

type Schemas = components['schemas']
export type Listing = Schemas['Summary']
export type ListingDetail = Schemas['ListingDetail']
export type JoinRequest = Schemas['JoinRequest']
export type Sport = Schemas['Sport']

export class ApiError extends Error {
  code: string
  fields: Record<string, string>

  constructor(code: string, message: string, fields: Record<string, string> = {}) {
    super(message)
    this.code = code
    this.fields = fields
  }
}

/** Gắn access token; hết hạn thì làm mới phiên rồi gửi lại đúng một lần. */
async function fetchWithSession(request: Request): Promise<Response> {
  await restoreSession()
  const token = useSession.getState().accessToken
  const retry = request.clone()
  const response = await fetch(withToken(request, token))
  if (response.status !== 401 || !token) return response

  await refreshSession()
  return fetch(withToken(retry, useSession.getState().accessToken))
}

function withToken(request: Request, token: string | null): Request {
  if (token) request.headers.set('Authorization', `Bearer ${token}`)
  return request
}

export const api = createClient<paths>({
  baseUrl: globalThis.location?.origin,
  fetch: fetchWithSession,
})

/** Trả dữ liệu khi thành công, ném `ApiError` khi server báo lỗi hoặc mất mạng. */
export async function unwrap<T>(
  call: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  let result
  try {
    result = await call
  } catch {
    throw new ApiError('NETWORK', 'Không kết nối được máy chủ. Hãy kiểm tra mạng rồi thử lại.')
  }
  if (result.response.ok) return result.data as T
  const problem = result.error as Partial<Schemas['Problem']> | undefined
  throw new ApiError(
    problem?.code ?? 'UNKNOWN',
    problem?.detail ?? 'Hệ thống gặp sự cố. Vui lòng thử lại sau.',
    problem?.errors,
  )
}

export function messageOf(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Có lỗi xảy ra. Vui lòng thử lại.'
}

/** Đưa lỗi từ server về đúng ô nhập và focus ô sai đầu tiên. */
export function showErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  knownFields: Path<T>[],
) {
  const fields = error instanceof ApiError ? error.fields : {}
  const matched = knownFields.filter((name) => fields[name])
  matched.forEach((name, index) => setError(name, { message: fields[name] }, { shouldFocus: index === 0 }))
  if (matched.length === 0) setError('root', { message: messageOf(error) })
}
