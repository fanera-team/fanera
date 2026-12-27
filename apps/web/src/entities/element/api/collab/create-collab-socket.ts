import {
  COLLAB_SOCKET_NAMESPACE,
  COLLAB_SOCKET_PATH,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from '@fanera/contracts'
import { getAccessToken } from '@/shared/api'
import { io, type Socket } from 'socket.io-client'

// фабрика, создающая новый Socket.IO-клиент для конкретной доски
export function createCollabSocket(boardId: string) {
  return io(`${location.origin}${COLLAB_SOCKET_NAMESPACE}`, {
    path: COLLAB_SOCKET_PATH,
    transports: ['websocket'],
    // функция нужна, чтобы Socket.IO мог получить
    // актуальный access-токен во время handshake,
    // например при переподключении токен уже мог обновиться
    auth: (sendPayload) => {
      sendPayload({ token: getAccessToken(), protocolVersion: 1 })
    },
    query: { boardId },
    autoConnect: false,
    reconnectionDelay: 500,
    reconnectionDelayMax: 10_000,
    randomizationFactor: 0.5,
  }) as Socket<ServerToClientEvents, ClientToServerEvents>
}
