export function BoardsCatalogLoading({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label}>
      <div aria-hidden="true" className="divide-border divide-y">
        {[1, 2, 3].map((row) => (
          <div
            key={row}
            className="min-h-24 gap-3 px-4 py-4 sm:min-h-32.25 sm:gap-6 sm:px-6 flex items-center"
          >
            <span className="bg-muted h-12 w-17.5 sm:h-17.5 sm:w-27.5 shrink-0" />
            <span className="min-w-0 gap-2.5 flex flex-1 flex-col">
              <span className="bg-muted h-4.25 w-55 max-w-full" />
              <span className="bg-muted h-3 w-32.5 max-w-full" />
            </span>
            <span className="max-w-42.5 gap-2 sm:w-[18%] xl:mr-[18%] flex w-1/4 flex-col">
              <span className="bg-muted h-2.5 w-21.25 max-w-full" />
              <span className="bg-muted h-3.25 w-16 max-w-full" />
            </span>
            <span className="w-5 shrink-0" />
          </div>
        ))}
      </div>
    </div>
  )
}
