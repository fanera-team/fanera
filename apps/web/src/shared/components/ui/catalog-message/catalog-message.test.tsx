import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { CatalogMessage } from './catalog-message'

it('announces the large error message and exposes the retry action', async () => {
  const user = userEvent.setup()
  const retry = vi.fn()
  const title = 'Loading failed'
  const description = 'Try again'
  const retryLabel = 'Retry'

  render(
    <CatalogMessage size="l" role="alert" title={title} description={description}>
      <button type="button" onClick={retry}>
        {retryLabel}
      </button>
    </CatalogMessage>,
  )

  const alert = screen.getByRole('alert')
  expect(within(alert).getByRole('heading', { name: title })).toBeVisible()
  expect(alert).toHaveTextContent(description)
  await user.click(screen.getByRole('button', { name: retryLabel }))
  expect(retry).toHaveBeenCalledOnce()
})
