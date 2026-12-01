import { problemSchema, type Problem } from '@fanera/contracts'

export class ApiError extends Error {
  readonly status: number
  readonly problem: Problem | null
  readonly retryAt: number | null

  constructor(
    status: number,
    problem: Problem | null,
    message?: string,
    retryAt: number | null = null,
  ) {
    super(message ?? problem?.detail ?? `HTTP ${status}`)
    this.status = status
    this.problem = problem
    this.retryAt = retryAt
  }
}

function getRetryAt(response: Response) {
  const header = response.headers.get('Retry-After')?.trim()
  if (!header) return null

  const deadline = /^\d+$/.test(header) ? Date.now() + Number(header) * 1000 : Date.parse(header)
  return Number.isFinite(deadline) ? deadline : null
}

export async function throwApiError(response: Response): Promise<never> {
  const retryAt = response.status === 429 ? getRetryAt(response) : null
  let problem: Problem | null = null
  if (response.headers.get('content-type')?.includes('application/problem+json')) {
    const body: unknown = await response.json().catch(() => null)
    const parsed = problemSchema.safeParse(body)
    if (parsed.success) problem = parsed.data
  }
  throw new ApiError(response.status, problem, undefined, retryAt)
}
