import { Toast } from '@base-ui/react/toast'
import { AlertCircle, X } from 'lucide-react'
import { m } from '@/i18n'
import { cn } from '@/lib/cn'

/** Connects notice publishers to the mounted toast provider. */
export const toastManager = Toast.createToastManager()

/** Renders store notices on the application's neutral, elevated surface. */
function AppToastViewport() {
  const { toasts } = Toast.useToastManager()

  return (
    <Toast.Portal>
      <Toast.Viewport className="fixed bottom-4 left-1/2 z-(--z-index-toast) flex w-[min(calc(100vw-2rem),26rem)] -translate-x-1/2 flex-col gap-2 outline-none">
        {toasts.map((toast) => {
          const isError = toast.type === 'error'
          return (
            <Toast.Root
              key={toast.id}
              toast={toast}
              data-slot="toast"
              data-tone={toast.type ?? 'info'}
              className={cn(
                'flex items-start gap-2.5 rounded-lg border border-(--color-line) bg-(--color-elevated) px-3.5 py-2.5 text-sm text-(--color-ink) shadow-lg',
                'transition-[opacity,transform] duration-150 data-starting-style:translate-y-2 data-starting-style:opacity-0 data-ending-style:opacity-0',
                isError &&
                  'shadow-[inset_4px_0_0_0_var(--color-danger),0_0_0_1px_var(--color-danger)]'
              )}
            >
              {isError && (
                <AlertCircle
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-(--color-danger)"
                />
              )}
              <Toast.Description className="min-w-0 flex-1 leading-snug" />
              <Toast.Close
                aria-hidden={false}
                aria-label={m.toast_close()}
                className="-mr-1 ml-1 inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1"
              >
                <X className="size-3.5" aria-hidden="true" />
              </Toast.Close>
            </Toast.Root>
          )
        })}
      </Toast.Viewport>
    </Toast.Portal>
  )
}

/** Connects the global notice manager to its mounted renderer. */
export function AppToaster() {
  return (
    <Toast.Provider toastManager={toastManager}>
      <AppToastViewport />
    </Toast.Provider>
  )
}
