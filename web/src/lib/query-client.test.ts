import { QueryObserver } from '@tanstack/react-query'
import { beforeEach, expect, it, vi } from 'vitest'
import { createQueryClient } from './query-client'
import { clearSession, setSession, useSession, type Me } from './session'

const mine = ['listings', 'mine']
const signIn = (id: string) =>
  setSession({ accessToken: `token-${id}`, expiresAt: '', user: { id, displayName: id, email: '' } as Me })

beforeEach(() => useSession.setState({ user: null, accessToken: null, ready: true }))

it('hết phiên thì dữ liệu của người cũ biến mất, người sau không thấy', () => {
  const queries = createQueryClient()
  signIn('a')
  queries.setQueryData(mine, 'kèo của a')
  clearSession()
  expect(queries.getQueryData(mine)).toBeUndefined()
  signIn('b')
  expect(queries.getQueryData(mine)).toBeUndefined()
})

it('kết quả về muộn của người cũ bị bỏ, màn hình đang mở tải lại cho người mới', async () => {
  const queries = createQueryClient()
  signIn('a')
  const answers: ((value: string) => void)[] = []
  const observer = new QueryObserver(queries, {
    queryKey: mine,
    queryFn: () => new Promise<string>((resolve) => answers.push(resolve)),
  })
  const stop = observer.subscribe(() => undefined)
  signIn('b')
  await vi.waitFor(() => expect(answers).toHaveLength(2))
  answers[0]?.('kèo của a')
  await Promise.resolve()
  expect(observer.getCurrentResult().data).toBeUndefined()
  answers[1]?.('kèo của b')
  await vi.waitFor(() => expect(observer.getCurrentResult().data).toBe('kèo của b'))
  stop()
})

it('làm mới phiên của cùng một người thì giữ dữ liệu', () => {
  const queries = createQueryClient()
  signIn('a')
  queries.setQueryData(mine, 'kèo của a')
  signIn('a')
  expect(queries.getQueryData(mine)).toBe('kèo của a')
})
