import { getAccessToken } from '@/shared/api'
import { io } from 'socket.io-client'

// фабрика, создающая новый Socket.IO-клиент для конкретной доски
export function createCollabSocket(boardId: string) {
  // namespace /collab
  return io(`${location.origin}/collab`, {
    path: '/collab/socket.io',
    transports: ['websocket'],
    auth: { token: getAccessToken(), protocolVersion: 1 },
    query: { boardId },
    reconnectionDelay: 500,
    reconnectionDelayMax: 10_000,
    randomizationFactor: 0.5,
  })
}
