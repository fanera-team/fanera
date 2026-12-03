import { RouterProvider } from 'react-router'
import { Toaster, TooltipProvider } from '@/shared/components/ui'
import { router } from './router'

function App() {
  return (
    <TooltipProvider>
      <RouterProvider router={router} />
      <Toaster />
    </TooltipProvider>
  )
}

export default App
