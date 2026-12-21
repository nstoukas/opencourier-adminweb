import React, { useState, useEffect, useRef } from 'react'
import { CheckCircle, Copy } from '@phosphor-icons/react'
import {
  Alert,
  AlertDescription,
  Button,
  DetailList,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Spinner,
  Input,
  useToast,
} from '@/admin-web-components'
import type { PartnerAdminDto } from '@/backend-admin-sdk'
import { useCreatePartnerMutation, useUpdatePartnerMutation } from '@/api/partnersApi'
import { usePartnerCreateForm, usePartnerUpdateForm } from '../hooks/form/usePartnerForm'
import { PickupAddressFields } from './PickupAddressFields'
import { buildPartnerCreateInput, buildPartnerUpdateInput, PartnerCreateFormValues, PartnerUpdateFormValues } from '@/utils/partnerFormInput'
import { mapLocationToPickupFormValues } from '@/utils/partnerPickupAddress'
import { ApiKeyShownOnce } from './ApiKeyShownOnce'
// TFunction is the type of t, so a plain helper can take it as a parameter.
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { useServerText } from '@/i18n/useServerText'
import { showMessage, type ShownMessage } from '@/i18n/shownMessage'

interface PartnerFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: 'create' | 'update'
  partner?: PartnerAdminDto
  // The button that opened the dialog: Radix does not give it focus back here, so we do.
  returnFocusTo?: React.RefObject<HTMLElement>
}

// What the Restaurant Added panel shows (spec 0024, AC-8): the name from the server's answer and
// the email and password the admin just typed. Held only in this dialog's state.
interface CreatedRestaurant {
  name: string
  email: string
  password: string
}

// Whether Copy All worked: "Copied" until the dialog closes, or a line saying to select the text.
type CopyState = 'idle' | 'copied' | 'failed'

// The restaurant dialogs (spec 0024): Add a Restaurant, then Restaurant Added; and Edit Details.
// The requests they send are the same as before the redesign (AC-7, AC-9).
// The dialog's title and description for each step: the forms, the Restaurant Added panel (spec 0024) and a webhook
// secret an edit made (spec 0079). A plain function, so the component keeps one line for it.
function dialogWords(
  t: TFunction,
  { step, name }: { step: 'create' | 'update' | 'added' | 'secret'; name: string },
): { title: string; description: string } {
  switch (step) {
    case 'secret':
      return { title: t('partners.webhook.shownTitle'), description: t('partners.webhook.shownDescription', { name }) }
    case 'added':
      return { title: t('partners.form.addedTitle'), description: t('partners.form.addedDescription') }
    case 'create':
      return { title: t('partners.form.addTitle'), description: t('partners.form.addDescription') }
    default:
      return { title: t('partners.form.editTitle'), description: t('partners.form.editDescription', { name }) }
  }
}

export const PartnerFormDialog: React.FC<PartnerFormDialogProps> = ({
  open,
  onOpenChange,
  mode,
  partner,
  returnFocusTo,
}) => {
  const { toast } = useToast()
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  // errorText: the server's refusal in the reader's language, or our own sentence when it gave none.
  const { errorText } = useServerText()
  const [createPartner, { isLoading: isCreating }] = useCreatePartnerMutation()
  const [updatePartner, { isLoading: isUpdating }] = useUpdatePartnerMutation()
  // Keys with their values, translated when drawn (src/i18n/shownMessage.ts).
  const [validationErrors, setValidationErrors] = useState<ShownMessage[]>([])
  const [created, setCreated] = useState<CreatedRestaurant | null>(null)
  const [copyState, setCopyState] = useState<CopyState>('idle')
  // Spec 0079 (AC-8): the webhook secret an edit made (an address saved on a restaurant without one), shown once.
  const [newSecret, setNewSecret] = useState<string | null>(null)

  const createForm = usePartnerCreateForm()
  const updateForm = usePartnerUpdateForm()

  const isLoading = isCreating || isUpdating

  // Row 291 review: reset only when the dialog opens, or opens on another restaurant. The page reads the restaurant
  // again after every save and every 30 s, each time as a new object; resetting on that wiped a new webhook secret
  // before it could be copied, and reset the form under the admin's typing. A ref keeps a value between renders
  // without causing one.
  const resetFor = useRef<string | null>(null)

  useEffect(() => {
    const key = open ? `${mode}:${partner?.id ?? ''}` : null
    const isNewOpening = key !== null && key !== resetFor.current
    resetFor.current = key
    if (isNewOpening) {
      setValidationErrors([])
      setCreated(null)
      setCopyState('idle')
      setNewSecret(null)
      if (mode === 'update' && partner) {
        updateForm.reset({
          // Partner.name is a required column in Prisma, so unlike the three fields below
          // it never arrives null — the others are all `String?`.
          name: partner.name,
          phoneNumber: partner.phoneNumber ?? '',
          logo: partner.logo ?? '',
          webhookUrl: partner.webhookUrl ?? '',
          usualPrepMinutes: String(partner.usualPrepMinutes),
          pickupAddress: mapLocationToPickupFormValues(partner.pickupAddress),
        })
      } else {
        createForm.reset()
      }
    }
  }, [open, mode, partner])

  const handleCreateSubmit = async (values: PartnerCreateFormValues) => {
    setValidationErrors([])
    setCreated(null)

    const buildRes = buildPartnerCreateInput(values)
    if (!buildRes.ok) {
      setValidationErrors(buildRes.errors)
      return
    }

    try {
      const saved = await createPartner(buildRes.value).unwrap()
      // No toast: the Restaurant Added panel is the confirmation (spec 0024, AC-8).
      // The SDK's nullability is unreliable here, so the typed name stands in if the answer lacks one.
      setCreated({ name: saved.name || buildRes.value.name, email: buildRes.value.email, password: buildRes.value.password })
    } catch (err: any) {
      toast({
        title: t('partners.form.createFailedTitle'),
        description: errorText(err, t('partners.form.createFailed')),
        variant: 'destructive',
      })
    }
  }

  const handleUpdateSubmit = async (values: PartnerUpdateFormValues) => {
    setValidationErrors([])

    if (!partner?.id) return

    const dirty = updateForm.formState.dirtyFields
    const payload: PartnerUpdateFormValues = {}

    if (dirty.name) payload.name = values.name
    if (dirty.phoneNumber) payload.phoneNumber = values.phoneNumber
    if (dirty.logo) payload.logo = values.logo
    if (dirty.webhookUrl) payload.webhookUrl = values.webhookUrl
    if (dirty.usualPrepMinutes) payload.usualPrepMinutes = values.usualPrepMinutes
    if (dirty.pickupAddress && Object.keys(dirty.pickupAddress).length > 0) {
      payload.pickupAddress = values.pickupAddress
    }

    const buildRes = buildPartnerUpdateInput(payload)
    if (!buildRes.ok) {
      setValidationErrors(buildRes.errors)
      return
    }

    // The request object, kept so its answer (which may hold a new webhook secret) can be dropped from the Redux store
    // once read: the secret must live only in this panel (adminweb AGENTS.md, as the API key card does).
    const request = updatePartner({ id: partner.id, data: buildRes.value })
    try {
      const saved = await request.unwrap()
      toast({ title: t('partners.form.updated') })
      if (saved.newWebhookSecret) {
        setNewSecret(saved.newWebhookSecret)
      } else {
        onOpenChange(false)
      }
    } catch (err: any) {
      toast({
        title: t('partners.form.updateFailedTitle'),
        description: errorText(err, t('partners.form.updateFailed')),
        variant: 'destructive',
      })
    } finally {
      request.reset()
    }
  }

  // Copy All: both lines at once, so nothing gets mistyped. The clipboard can be missing (plain
  // http away from localhost) or refuse; then the values stay on screen to select by hand.
  const copyAll = async () => {
    if (!created) return
    try {
      // The DOM types say the clipboard always exists, but browsers leave it out on insecure pages:
      // then this line throws a TypeError, which the catch below turns into the "select" line.
      await navigator.clipboard.writeText(
        t('partners.form.clipboard', { email: created.email, password: created.password }),
      )
      setCopyState('copied')
    } catch {
      setCopyState('failed')
    }
  }

  // The title and description stay the same while the dialog animates closed, because `created`
  // is only cleared after the close (onCloseAutoFocus) or on the next open (adminweb AGENTS.md).
  const { title, description } = dialogWords(t, {
    step: newSecret ? 'secret' : created ? 'added' : mode,
    name: partner?.name || t('partners.form.thisRestaurant'),
  })
  // The Restaurant Added panel and a new webhook secret are shown once: only their Done closes the dialog. Nor does it
  // close during a save: the answer may bring that one time secret, and a closed dialog would lose it (agy's review).
  const holdOpen = isLoading || created !== null || newSecret !== null

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // While it saves, or a new webhook secret shows, nothing here closes the dialog (spec 0079, AC-8).
        if (!next && (isLoading || newSecret)) return
        onOpenChange(next)
      }}
    >
      <DialogContent
        className="sm:max-w-xl max-h-[90vh] overflow-y-auto"
        hideCloseButton={isLoading || newSecret !== null}
        // The Restaurant Added panel is the only time the password is shown, so only Done closes
        // it: Escape and a click outside do nothing there (spec 0024, AC-8).
        onEscapeKeyDown={(event) => {
          if (holdOpen) event.preventDefault()
        }}
        onPointerDownOutside={(event) => {
          if (holdOpen) event.preventDefault()
        }}
        onCloseAutoFocus={(event) => {
          // Forget the password or the secret once the dialog has closed, and give focus back to its button.
          setCreated(null)
          setNewSecret(null)
          setCopyState('idle')
          if (returnFocusTo?.current) {
            event.preventDefault()
            returnFocusTo.current.focus()
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        {validationErrors.length > 0 ? (
          <div className="bg-destructive/15 text-destructive p-3 rounded-md text-sm space-y-1">
            {validationErrors.map((err, idx) => (
              <p key={idx}>
                {'• '}
                {showMessage(err, t)}
              </p>
            ))}
          </div>
        ) : null}

        {newSecret ? (
          <ApiKeyShownOnce
            apiKey={newSecret}
            label={t('partners.webhook.secretLabel')}
            warning={t('partners.webhook.secretWarning')}
            copyFailed={t('partners.form.copyFailed')}
            onDone={() => onOpenChange(false)}
          />
        ) : created ? (
          <div className="space-y-4">
            <Alert variant="success">
              <CheckCircle aria-hidden="true" className="h-4 w-4" />
              <AlertDescription>
                {t('partners.form.addedAlert', { name: created.name })}
              </AlertDescription>
            </Alert>
            <DetailList
              items={[
                { label: t('partners.form.email'), value: created.email, mono: true },
                { label: t('partners.form.password'), value: created.password, mono: true },
              ]}
            />
            {copyState === 'failed' ? (
              <p className="text-sm text-destructive" role="status">
                {t('partners.form.copyFailed')}
              </p>
            ) : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={copyAll}>
                <Copy aria-hidden="true" className="mr-2 h-4 w-4" />
                {copyState === 'copied' ? t('partners.form.copied') : t('partners.form.copyAll')}
              </Button>
              <Button type="button" onClick={() => onOpenChange(false)}>
                {t('partners.form.done')}
              </Button>
            </DialogFooter>
          </div>
        ) : mode === 'create' ? (
          <Form {...createForm}>
            <form onSubmit={createForm.handleSubmit(handleCreateSubmit)} className="space-y-4">
              <FormField
                control={createForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('partners.form.name')}</FormLabel>
                    <FormControl>
                      <Input placeholder={t('partners.form.namePlaceholder')} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={createForm.control}
                name="phoneNumber"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('partners.form.phone')}</FormLabel>
                    <FormControl>
                      <Input placeholder={t('partners.form.phonePlaceholder')} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <PickupAddressFields form={createForm} />

              {/* Spec 0023 (AC-9): the order form starts its "Ready in" from this. */}
              <FormField
                control={createForm.control}
                name="usualPrepMinutes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('partners.form.usualPrep')}</FormLabel>
                    <FormControl>
                      <Input inputMode="numeric" placeholder="15" {...field} />
                    </FormControl>
                    <p className="text-xs text-muted-foreground">{t('partners.form.usualPrepHint')}</p>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={createForm.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('partners.form.signInEmail')}</FormLabel>
                    <FormControl>
                      <Input type="email" placeholder={t('partners.form.emailPlaceholder')} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={createForm.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('partners.form.password')}</FormLabel>
                    <FormControl>
                      <Input type="password" placeholder={t('partners.form.passwordPlaceholder')} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <DialogFooter className="pt-2">
                <Button type="button" variant="ghost" disabled={isLoading} onClick={() => onOpenChange(false)}>
                  {t('common.cancel')}
                </Button>
                <Button type="submit" disabled={isLoading}>
                  {isLoading ? <Spinner className="mr-2" /> : null}
                  {t('partners.form.submitAdd')}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        ) : (
          <Form {...updateForm}>
            <form onSubmit={updateForm.handleSubmit(handleUpdateSubmit)} className="space-y-4">
              <FormField
                control={updateForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('partners.form.name')}</FormLabel>
                    <FormControl>
                      <Input placeholder={t('partners.form.namePlaceholder')} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={updateForm.control}
                name="phoneNumber"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('partners.form.phone')}</FormLabel>
                    <FormControl>
                      <Input placeholder={t('partners.form.phonePlaceholder')} {...field} value={field.value ?? ''} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Spec 0023 (AC-9): the order form starts its "Ready in" from this. */}
              <FormField
                control={updateForm.control}
                name="usualPrepMinutes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('partners.form.usualPrep')}</FormLabel>
                    <FormControl>
                      <Input inputMode="numeric" placeholder="15" {...field} />
                    </FormControl>
                    <p className="text-xs text-muted-foreground">{t('partners.form.usualPrepHint')}</p>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={updateForm.control}
                name="logo"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('partners.form.logoUrl')}</FormLabel>
                    <FormControl>
                      <Input placeholder="https://..." {...field} value={field.value ?? ''} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={updateForm.control}
                name="webhookUrl"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('partners.form.webhookUrl')}</FormLabel>
                    <FormControl>
                      <Input placeholder="https://..." {...field} value={field.value ?? ''} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <PickupAddressFields form={updateForm} />

              <DialogFooter className="pt-2">
                <Button type="button" variant="ghost" disabled={isLoading} onClick={() => onOpenChange(false)}>
                  {t('common.cancel')}
                </Button>
                <Button type="submit" disabled={isLoading}>
                  {isLoading ? <Spinner className="mr-2" /> : null}
                  {t('partners.form.saveChanges')}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        )}
      </DialogContent>
    </Dialog>
  )
}
