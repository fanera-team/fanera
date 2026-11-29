import { problemSchema, type Problem } from '@fanera/contracts'

export class ApiError extends Error {
  readonly status: number
  readonly problem: Problem | null

  constructor(status: number, problem: Problem | null, message?: string) {
    super(message ?? problem?.detail ?? `HTTP ${status}`)
    this.status = status
    this.problem = problem
  }
}

export async function throwApiError(response: Response): Promise<never> {
  let problem: Problem | null = null
  if (response.headers.get('content-type')?.includes('application/problem+json')) {
    const body: unknown = await response.json().catch(() => null)
    const parsed = problemSchema.safeParse(body)
    if (parsed.success) problem = parsed.data
  }
  throw new ApiError(response.status, problem)
}
