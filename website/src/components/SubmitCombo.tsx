/** Submit a Combo (specs 038 and 039): gloves and a knife from the playground's picker, which opens
 * in the window in place of the form, a description, and an optional contact, sent to the inbox
 * Worker at the site's own address. A pair the site has gets a notice, and a question why it's sent
 * anyway. */
import { useEffect, useId, useRef, useState, type FormEvent, type RefObject } from 'react'
import { FiInfo, FiPlus } from 'react-icons/fi'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { copyUrl, pictureUrl } from '@/api/images'
import { finishCombosQuery } from '@/api/queries'
import { useApi } from '@/api/useApi'
import { CatalogImage } from '@/components/CatalogImage'
import { Failure } from '@/forms/Failure'
import { Actions, FIELD, FieldError, LINK, Label, Trap } from '@/forms/fields'
import { FormWindow } from '@/forms/FormWindow'
import { touchFirst } from '@/forms/keyboard'
import { Result } from '@/forms/Result'
import { MAX_CONTACT, MAX_DESCRIPTION, hasText } from '@/forms/submission'
import { Picker, type Side } from '@/viewer/Picker'
import { kindOf, lookUp, type Pick } from '@/viewer/pair'
import { comboBody, comboSubmission } from './comboSubmission'

const TILES: Record<Side, { name: string; empty: string }> = {
  gloves: { name: 'Gloves', empty: 'Choose gloves' },
  knife: { name: 'Knife', empty: 'Choose a knife' },
}

/** The page's address of the site's combo of this pair, or null: there is none, one of the two
 * isn't chosen, or the combos are loading or couldn't be loaded. */
function useComboOnSite(gloves: Pick | null, knife: Pick | null): string | null {
  const api = useApi()
  const queryClient = useQueryClient()
  const { data } = useQuery({
    ...finishCombosQuery(api, queryClient, 'gloves', gloves?.type ?? '', gloves?.finish ?? ''),
    enabled: gloves !== null && knife !== null,
  })
  if (!gloves || !knife) return null
  const combo = data?.find((one) => one.knife.type_slug === knife.type && one.knife.finish_slug === knife.finish)
  return combo ? `/gloves/${gloves.type}/${gloves.finish}#${combo.id}` : null
}

/** One of the two choices: what to choose, or the chosen finish. Opens the picker. */
function Tile({
  side,
  pick,
  button,
  errorId,
  onOpen,
}: {
  side: Side
  pick: Pick | null
  button: RefObject<HTMLButtonElement | null>
  /** The line that says it's missing, while it is. */
  errorId: string | undefined
  onOpen(): void
}) {
  const found = pick && lookUp(kindOf(side), pick)
  const { name, empty } = TILES[side]
  return (
    <button
      ref={button}
      type="button"
      aria-label={found ? `${name}: ${found.type.name} | ${found.finish.name}` : empty}
      aria-describedby={errorId}
      onClick={onOpen}
      className={
        'flex h-40 md:h-44 min-w-0 flex-col rounded-lg border bg-white/6 p-3 md:p-4 text-left text-white cursor-pointer ' +
        'transition-colors hover:bg-white/10 focus-visible:bg-white/10 ' +
        (errorId ? 'border-problem' : 'border-white/10')
      }
    >
      {found ? (
        <>
          <CatalogImage
            key={found.finish.id}
            src={copyUrl(found.finish.image_key)}
            fallback={pictureUrl(found.finish.image)}
            alt=""
            draggable={false}
            className="w-full min-h-0 flex-1 object-contain"
          />
          <span className="mt-2 w-full truncate text-xs md:text-sm text-white/60">{found.type.name}</span>
          <span className="text-sm md:text-base leading-tight font-medium">{found.finish.name}</span>
        </>
      ) : (
        <span className="flex w-full flex-1 flex-col items-center justify-center gap-3">
          <span aria-hidden="true" className="flex size-11 items-center justify-center rounded-lg bg-white/8">
            <FiPlus className="size-5" strokeWidth={2.25} />
          </span>
          <span className="text-sm md:text-base font-medium">{empty}</span>
        </span>
      )}
    </button>
  )
}

export function SubmitCombo({ onClose }: { onClose(byKeyboard: boolean): void }) {
  const api = useApi()
  const { draft, phase, failure } = comboSubmission.use()
  const { gloves, knife } = draft
  const onSite = useComboOnSite(gloves, knife)
  const [picking, setPicking] = useState<Side | null>(null)
  // Send was pressed without what it needs; each goes once its field has it.
  const [tried, setTried] = useState({ pair: false, reason: false })
  const glovesTile = useRef<HTMLButtonElement>(null)
  const knifeTile = useRef<HTMLButtonElement>(null)
  const description = useRef<HTMLTextAreaElement>(null)
  const lastPicked = useRef<Side | null>(null)
  const id = useId()
  const sending = phase === 'sending'
  const sent = phase === 'sent'
  const tiles = { gloves: glovesTile, knife: knifeTile }

  // Back on the tile once the picker is gone.
  useEffect(() => {
    if (picking === null && lastPicked.current) {
      const tile = lastPicked.current === 'gloves' ? glovesTile : knifeTile
      tile.current?.focus({ preventScroll: true })
    }
    lastPicked.current = picking
  }, [picking])

  const noPair = tried.pair && (!gloves || !knife)
  const noReason = tried.reason && onSite !== null && !hasText(draft.description)
  const missingPair = !gloves && !knife ? 'Choose gloves and a knife.' : gloves ? 'Choose a knife.' : 'Choose gloves.'

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (sending) return
    if (!gloves || !knife) {
      setTried({ pair: true, reason: false })
      ;(gloves ? knifeTile : glovesTile).current?.focus()
      return
    }
    if (onSite && !hasText(draft.description)) {
      setTried({ pair: false, reason: true })
      description.current?.focus()
      return
    }
    void comboSubmission.send((id, draft) => api.submit('combo', { id, ...comboBody(draft) }))
  }
  const close = (byKeyboard: boolean) => {
    // Out of the picker first, back to the form.
    if (picking) return setPicking(null)
    comboSubmission.close()
    onClose(byKeyboard)
  }
  const tile = (side: Side) => (
    <Tile
      side={side}
      pick={draft[side]}
      button={tiles[side]}
      errorId={noPair && !draft[side] ? `${id}-pair` : undefined}
      onOpen={() => !sending && setPicking(side)}
    />
  )

  return (
    <FormWindow
      title="Submit a Combo"
      titleHidden={sent}
      firstField={glovesTile}
      onClose={close}
      cover={
        picking && (
          <Picker
            key={picking}
            side={picking}
            current={draft[picking]}
            focusSearch={!touchFirst()}
            fills
            cannotDraw={() => false}
            onChoose={(pick) => {
              comboSubmission.write({ [picking]: pick })
              setTried({ pair: false, reason: false })
              setPicking(null)
            }}
            onClose={() => setPicking(null)}
          />
        )
      }
    >
      <Result phase={phase} title="Thanks, your combo is in" onDone={close}>
        We look at every one. If you left a contact, we may write to you about it.
      </Result>
      {!sent && (
        <form noValidate onSubmit={submit} className="relative flex-1 flex flex-col px-4 pt-4 pb-6 md:px-8 md:pb-8">
          {failure && <Failure reason={failure} what="combo" kept="picked or typed" />}
          <div className="grid grid-cols-2 gap-2 md:gap-4">
            {tile('gloves')}
            {tile('knife')}
          </div>
          {noPair && <FieldError id={`${id}-pair`}>{missingPair}</FieldError>}
          {/* Always there, so a screen reader hears the notice. */}
          <div aria-live="polite">
            {onSite && (
              <p className="mt-2 md:mt-4 flex items-start gap-3 rounded-lg bg-notice/10 px-4 py-3 text-sm text-white">
                <FiInfo aria-hidden="true" className="size-5 shrink-0 text-notice" />
                <span>
                  This combo is already on the site.{' '}
                  <a href={onSite} target="_blank" rel="noopener" className={LINK}>
                    See it
                  </a>
                </span>
              </p>
            )}
          </div>
          <div className="mt-5">
            <Label htmlFor={`${id}-description`} optional={!onSite}>
              {onSite ? 'Why submit it anyway?' : 'Description'}
            </Label>
            <textarea
              ref={description}
              id={`${id}-description`}
              name="description"
              required={onSite !== null}
              maxLength={MAX_DESCRIPTION}
              placeholder={onSite ? 'What would you change or add?' : 'What makes this pair work?'}
              value={draft.description}
              readOnly={sending}
              aria-invalid={noReason || undefined}
              aria-describedby={noReason ? `${id}-reason` : undefined}
              onChange={(event) => comboSubmission.write({ description: event.target.value })}
              className={`${FIELD} text-base block h-28 shrink-0 resize-none py-3`}
            />
            {noReason && <FieldError id={`${id}-reason`}>Tell us why, as we already have this one.</FieldError>}
          </div>
          <div className="mt-5">
            <Label htmlFor={`${id}-contact`} optional>
              Contact
            </Label>
            <input
              id={`${id}-contact`}
              name="contact"
              type="text"
              maxLength={MAX_CONTACT}
              autoComplete="off"
              autoCapitalize="none"
              placeholder="Email or Discord, for credit or an answer"
              value={draft.contact}
              readOnly={sending}
              onChange={(event) => comboSubmission.write({ contact: event.target.value })}
              className={`${FIELD} text-base h-12`}
            />
          </div>
          <Trap value={draft.topic} onChange={(topic) => comboSubmission.write({ topic })} />
          <Actions send={failure ? 'Try again' : 'Send combo'} sending={sending} onCancel={close} />
        </form>
      )}
    </FormWindow>
  )
}
