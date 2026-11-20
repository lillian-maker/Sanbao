/** W1 (ADR-0505 D3): the composer's presentation state. Derived only from props the page
 *  already owns — precedence running > submitting > blocked > editing > idle. The send gate
 *  stays `canSubmit`/`sendBlocked`; this never authorizes anything. */
export function composerStateOf(input: {
  readonly executing: boolean
  readonly paused: boolean
  readonly busy: boolean
  readonly uncertain: boolean
  readonly sendBlocked: string | null
  readonly draft: string
}): 'idle' | 'editing' | 'submitting' | 'running' | 'paused' | 'blocked' {
  if (input.executing) return input.paused ? 'paused' : 'running'
  if (input.busy || input.uncertain) return 'submitting'
  if (input.sendBlocked !== null) return 'blocked'
  return input.draft.trim() !== '' ? 'editing' : 'idle'
}
