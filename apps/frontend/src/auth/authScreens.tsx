import { PageLoadingState } from '@/components/common/LoadingState'

/** Shows the shared loading screen and announces the stage-specific message. */
export function AuthLoading({ message }: { message: string }) {
  return <PageLoadingState statusLabel={message} />
}
