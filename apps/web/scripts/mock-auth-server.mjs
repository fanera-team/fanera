/* global Buffer, URL, console */
import { randomUUID } from 'node:crypto'
import { createServer, STATUS_CODES } from 'node:http'

const host = '127.0.0.1'
const port = 3001
const cookiePath = 'Path=/api/auth; HttpOnly; SameSite=Lax'
const users = new Map([
  [
    'test@example.com',
    {
      password: 'Password123!',
      user: { id: randomUUID(), name: 'Test User', avatarUrl: null },
    },
  ],
])
const sessions = new Map()

function sendJson(response, status, body, contentType = 'application/json') {
  response.writeHead(status, { 'Content-Type': contentType })
  response.end(JSON.stringify(body))
}

function sendProblem(response, status, code) {
  sendJson(
    response,
    status,
    { type: 'about:blank', title: STATUS_CODES[status], status, code },
    'application/problem+json',
  )
}

function sendAuth(response, status, user) {
  sendJson(response, status, { accessToken: randomUUID(), expiresIn: 900, user })
}

function startSession(response, status, user) {
  const sessionId = randomUUID()
  sessions.set(sessionId, user)
  response.setHeader('Set-Cookie', `rt=${sessionId}; ${cookiePath}`)
  sendAuth(response, status, user)
}

async function readJson(request) {
  const chunks = []
  for await (const chunk of request) {
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

const server = createServer(async (request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost')
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST')
    sendProblem(response, 405, 'METHOD_NOT_ALLOWED')
    return
  }

  const sessionId = /(?:^|;\s*)rt=([^;]+)/.exec(request.headers.cookie ?? '')?.[1]

  if (pathname === '/api/auth/refresh') {
    const user = sessions.get(sessionId)
    if (user) sendAuth(response, 200, user)
    else sendProblem(response, 401, 'UNAUTHORIZED')
    return
  }

  if (pathname === '/api/auth/logout') {
    sessions.delete(sessionId)
    response.writeHead(204, { 'Set-Cookie': `rt=; ${cookiePath}; Max-Age=0` })
    response.end()
    return
  }

  if (pathname !== '/api/auth/login' && pathname !== '/api/auth/register') {
    sendProblem(response, 404, 'NOT_FOUND')
    return
  }

  const body = await readJson(request).catch(() => null)
  if (typeof body?.email !== 'string' || typeof body?.password !== 'string') {
    sendProblem(response, 400, 'BAD_REQUEST')
    return
  }

  const email = body.email.trim().toLowerCase()
  const { password } = body
  const existing = users.get(email)
  if (pathname === '/api/auth/login') {
    if (existing && existing.password === password) startSession(response, 200, existing.user)
    else sendProblem(response, 401, 'INVALID_CREDENTIALS')
    return
  }

  if (existing) {
    sendProblem(response, 409, 'EMAIL_ALREADY_EXISTS')
    return
  }

  const name = typeof body.name === 'string' ? body.name.trim() : ''
  if (!email || !name || name.length > 100 || password.length < 8 || password.length > 128) {
    sendProblem(response, 400, 'BAD_REQUEST')
    return
  }

  const user = { id: randomUUID(), name, avatarUrl: null }
  users.set(email, { password, user })
  startSession(response, 201, user)
})

server.listen(port, host, () => {
  console.log(`Mock auth server listening on http://${host}:${port}`)
})
