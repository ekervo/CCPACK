import { createHash, randomBytes } from 'node:crypto'
import type { IncomingMessage } from 'node:http'
import { sql } from './db'
import { ApiError } from './errors'

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

/** Creates an anonymous player and returns a bearer token (shown once). */
export async function createSession(): Promise<{ token: string; userId: string }> {
  const token = randomBytes(32).toString('hex')
  const userId = await sql.begin(async (tx) => {
    const [user] = await tx<{ id: string }[]>`INSERT INTO users DEFAULT VALUES RETURNING id`
    await tx`INSERT INTO sessions (token_hash, user_id) VALUES (${hashToken(token)}, ${user.id})`
    return user.id
  })
  return { token, userId }
}

export async function requireUser(req: IncomingMessage): Promise<string> {
  const header = req.headers.authorization ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (!token) throw new ApiError(401, 'UNAUTHENTICATED', 'Missing session token')
  const [row] = await sql<{ user_id: string }[]>`
    SELECT user_id FROM sessions WHERE token_hash = ${hashToken(token)}`
  if (!row) throw new ApiError(401, 'UNAUTHENTICATED', 'Invalid session token')
  return row.user_id
}
