import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { API_BINARY, CACHE, DATABASE, DATABASE_URL } from './env.ts'

const COMPOSE = fileURLToPath(new URL('../../../compose.yaml', import.meta.url))

function psql(database: string, statements: string[]): string {
  const commands = statements.flatMap((sql) => ['-c', sql])
  return execFileSync(
    'docker',
    [
      ...['compose', '-f', COMPOSE, 'exec', '-T', 'db'],
      ...['psql', '-U', 'matching', '-d', database, '-v', 'ON_ERROR_STOP=1', '-qAt', ...commands],
    ],
    { encoding: 'utf8' },
  ).trim()
}

export function recreateDatabase() {
  psql('postgres', [`DROP DATABASE IF EXISTS ${DATABASE} WITH (FORCE)`, `CREATE DATABASE ${DATABASE}`])
}

/** Dựng trạng thái mà API không cho tạo, ví dụ kèo đã qua giờ chơi. Chỉ chạm database kiểm thử. */
export const sql = (statement: string) => psql(DATABASE, [statement])

/** Cấp quyền bằng đúng lệnh vận hành, vì cờ quản trị không đặt được qua API. */
export const grantAdmin = (email: string) =>
  execFileSync(API_BINARY, ['grant-admin', email], {
    cwd: CACHE,
    env: { PATH: process.env.PATH, DATABASE_URL },
    encoding: 'utf8',
    stdio: 'pipe',
  })
