import { boardListSchema, type BoardList } from '@fanera/contracts'
import { apiRequest } from '@/shared/api'

const BOARD_LIST_REQUEST_TIMEOUT_MS = 15_000

export async function getBoards(
  workspaceId: string,
  { cursor, signal }: { cursor: string | null; signal: AbortSignal },
): Promise<BoardList> {
  signal.throwIfAborted()

  const path = `/workspaces/${encodeURIComponent(workspaceId)}/boards`
  const search = cursor === null ? '' : `?${new URLSearchParams({ cursor })}`
  const controller = new AbortController()
  const abortRequest = () => controller.abort(signal.reason)
  signal.addEventListener('abort', abortRequest, { once: true })
  const timeout = setTimeout(() => {
    controller.abort(new DOMException('Board list request timed out', 'TimeoutError'))
  }, BOARD_LIST_REQUEST_TIMEOUT_MS)

  try {
    // The API client can also wait for a shared session refresh outside fetch.
    const aborted = new Promise<never>((_, reject) => {
      controller.signal.addEventListener('abort', () => reject(controller.signal.reason), {
        once: true,
      })
    })
    const boards = apiRequest(`${path}${search}`, {
      method: 'GET',
      signal: controller.signal,
    }).then(async (response) => boardListSchema.parse(await response.json()))
    return await Promise.race([boards, aborted])
  } finally {
    clearTimeout(timeout)
    signal.removeEventListener('abort', abortRequest)
  }
}
