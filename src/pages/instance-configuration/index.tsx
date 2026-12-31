import {
  useGetInstanceConfigOptionsQuery,
  useGetInstanceConfigQuery,
  useSetInstanceConfigMutation,
} from "@/api/configApi";
import { useToast } from "@/admin-web-components";
import type { PayoutPolicyName } from "@/backend-admin-sdk";
import { LoadNotice } from "@/components/LoadNotice";
import { DefaultLayout } from "@/components/layouts/DefaultLayout";
import { PageHeader } from "@/components/layouts/PageHeader";
import { useFormat } from "@/i18n/useFormat";
import { useServerText } from "@/i18n/useServerText";
import {
  InstanceCard,
  optionLabel as optionWords,
  MatchingCard,
  OffersCard,
  TwoOrdersCard,
  RestaurantDelaysCard,
  PricingCard,
  PrivacyCard,
  PublicPagesCard,
  RiderPayCard,
  ShiftsCard,
  ReviewRequestsCard,
  TimeWorkedCard,
  BoxCard,
  FairnessCard,
  ServiceAreaCard,
  PUBLIC_PAGES,
  type PublicPage,
} from "@/modules/instance-config/cards/SettingsCards";
import { PublicPageEditor } from "@/modules/instance-config/PublicPageEditor";
import { RemovalReasonsCard } from "@/modules/instance-config/cards/RemovalReasonsCard";
import { ChangeHistoryCard } from "@/modules/instance-config/cards/ChangeHistoryCard";
import { ReassignmentPayoutPolicyEditor } from "@/modules/instance-config/components/ReassignmentPayoutPolicyEditor";
import { LeaveGuard } from "@/modules/instance-config/LeaveGuard";
import { SaveBar } from "@/modules/instance-config/SaveBar";
import { SectionMenu, SectionSkeleton, sectionMarks } from "@/modules/instance-config/SectionMenu";
import {
  sectionOf,
  type SectionId,
} from "@/modules/instance-config/settingSections";
import {
  OpenSectionContext,
  focusSection,
  useOpenSection,
  useSectionFocus,
} from "@/modules/instance-config/openSection";
import {
  EMPTY_FORM,
  blockers as findBlockers,
  sameValue,
  formFromSettings,
  pendingChanges,
  savePayload,
  successMessage,
  withSettingName,
  type SettingKey,
  type SettingsForm,
} from "@/modules/instance-config/settingsDiff";
import type { ReactElement } from "react";
import type { NextPageWithLayout } from "@/pages/_app";
import dynamic from "next/dynamic";
import { ArrowLeft } from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

// The map's placeholder while it loads. A component of its own, so it can ask for its words.
function MapLoading() {
  const { t } = useTranslation();
  return (
    <div className="flex h-[400px] w-full items-center justify-center rounded-lg bg-muted text-muted-foreground">
      {t("settings.page.loadingMap")}
    </div>
  );
}

// The drawing tool loads only in the browser (Leaflet needs `window`).
const AdminMap = dynamic(() => import("@/components/Map"), {
  ssr: false,
  loading: () => <MapLoading />,
});

// Where a setting stands, as a function that is the same on every draw.
const sectionForKey = (key: SettingKey): SectionId => sectionOf[key];

// The public page entry for a view (the table lives beside the card that lists them).
// Every view has an entry, so the throw is never reached; it only tells TypeScript so.
const pageOf = (view: PublicPage) => {
  const page = PUBLIC_PAGES.find((candidate) => candidate.view === view);
  if (!page) throw new Error(`No public page entry for ${view}`);
  return page;
};

// Co-op settings (specs 0010, 0102): a menu, one section at a time, and one save bar that lists every
// section's changes as "old → new" and sends only those. The dropped rider pay policies and the public
// pages keep their own Save.
const InstanceConfigurationPage: NextPageWithLayout = () => {
  const instanceConfigOptionsResponse = useGetInstanceConfigOptionsQuery({});
  const instanceConfigResponse = useGetInstanceConfigQuery({});
  const [setInstanceConfigMutation] = useSetInstanceConfigMutation();
  const { toast } = useToast();
  // useTranslation gives t, which looks a key up in the reader's language; the page redraws on a switch,
  // so the save bar's list (worked out below while drawing) follows the language too.
  const { t } = useTranslation();
  const { language } = useFormat();
  // errorText: the server's refusal in the reader's language when it sent a known code, else its own words.
  const { errorText } = useServerText();
  // What the co-op calls its pay policies (row 390).
  const policyNames = instanceConfigResponse.data?.reassignmentPayoutPolicyNames;
  // Words for an option's code in the save bar, by setting (optionLabel in SettingsCards).
  const optionLabel = useCallback(
    (key: SettingKey, option: string) => optionWords(t, key, option, policyNames, language),
    [t, policyNames, language],
  );

  const open = useOpenSection();
  const goTo = useSectionFocus(open, sectionForKey);

  const data = instanceConfigResponse.data;
  const loaded = !!data;
  const options = instanceConfigOptionsResponse.data;
  // The settings and their lists of choices count as one question: without the lists the choices would
  // stand empty (spec 0102, AC-15).
  const ready = loaded && options !== undefined;
  const load = {
    currentData: ready ? data : undefined,
    error: instanceConfigResponse.error ?? instanceConfigOptionsResponse.error,
    isFetching: instanceConfigResponse.isFetching || instanceConfigOptionsResponse.isFetching,
    fulfilledTimeStamp: instanceConfigResponse.fulfilledTimeStamp,
    refetch: () => {
      if (instanceConfigResponse.error !== undefined) void instanceConfigResponse.refetch();
      if (instanceConfigOptionsResponse.error !== undefined) void instanceConfigOptionsResponse.refetch();
    },
  };
  // `as Record<…>`: the SDK types `details` loosely; it is the backend's free JSON object.
  const savedDetails = useMemo(
    () => ((data?.details as Record<string, unknown> | undefined) ?? {}),
    [data],
  );

  // What is saved (null until it loads) and what the boxes hold.
  const saved = useMemo<SettingsForm | null>(
    () => (data ? formFromSettings(data as Record<string, any>) : null),
    [data],
  );
  // The representative's edits, laid over the saved settings. A refetch (after any save on this
  // page, the policy editor's and the public pages' included) then only moves the "old" values;
  // an edit stays until Discard, or until it equals the saved value (row 87 review).
  // `Partial<SettingsForm>` = the same shape with every field optional.
  const [overrides, setOverrides] = useState<Partial<SettingsForm>>({});
  const edited = useMemo<SettingsForm>(
    () => ({ ...(saved ?? EMPTY_FORM), ...overrides }),
    [saved, overrides],
  );
  // Row 389: a refused save in the reader's language, with the setting's name as its box shows it.
  const refusalText = (error: unknown, fallback: string) =>
    errorText(withSettingName(t, error, edited), fallback);
  // Bumped on Discard so the map draws the saved area again (it reads its shape only when it mounts).
  const [mapKey, setMapKey] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [isSavingPayoutPolicies, setIsSavingPayoutPolicies] = useState(false);
  // From a successful save until the saved values are read again: the bar still lists the changes, but nothing is unsaved.
  const [justSaved, setJustSaved] = useState(false);
  // Counts the edits, so one typed while a save is on its way is not taken for saved.
  const edits = useRef(0);
  // The policy editor keeps its own rows; it only says whether they differ from the saved ones.
  const [policiesDirty, setPoliciesDirty] = useState(false);
  // Why the last save was refused, in the bar until the next try, Discard or edit.
  const [saveError, setSaveError] = useState<string | null>(null);

  // Each time the settings arrive, an edit that now equals its saved value is dropped: after the
  // bar's own save, its changes become the saved values and leave the bar.
  useEffect(() => {
    if (!saved) return;
    setJustSaved(false);
    setOverrides((current) => {
      const kept: Partial<SettingsForm> = {};
      // `Object.keys(...) as SettingKey[]`: TypeScript types Object.keys as string[].
      for (const key of Object.keys(current) as SettingKey[]) {
        if (!sameValue(key, current[key], saved[key])) {
          (kept as Record<string, unknown>)[key] = current[key];
        }
      }
      return kept;
    });
  }, [saved]);

  // `useCallback` keeps the same function between draws, so the cards and the map do not
  // redraw for nothing.
  const set = useCallback(
    <K extends SettingKey>(key: K, value: SettingsForm[K]) => {
      setSaveError(null);
      setJustSaved(false);
      edits.current += 1;
      setOverrides((current) => ({ ...current, [key]: value }));
    },
    [],
  );
  const handleMapUpdate = useCallback(
    (region: unknown) => set("region", region),
    [set],
  );

  const changes = useMemo(
    () => pendingChanges(t, language, saved, edited, optionLabel),
    [t, language, saved, edited, optionLabel],
  );
  const blockers = useMemo(
    () => findBlockers(t, changes, edited, saved),
    [t, changes, edited, saved],
  );

  const handleDiscard = () => {
    setOverrides({});
    setSaveError(null);
    setMapKey((key) => key + 1);
  };

  const handleSave = async () => {
    if (changes.length === 0 || blockers.length > 0 || busy) return;
    setIsSaving(true);
    const editsSent = edits.current;
    setSaveError(null);
    try {
      // .unwrap() makes a refused save throw; configApi's queryFn returns `{ error }` instead of
      // throwing, so without it a 400 would be reported as success. `as any`: the SDK input type
      // has no room for a partial body, which the backend accepts (spec 0010, Data model).
      await setInstanceConfigMutation(
        // basedOnUpdatedAt: the server refuses the save when the settings changed since they were read (row 399).
        { ...savePayload(changes, edited, savedDetails), basedOnUpdatedAt: data?.updatedAt } as any,
      ).unwrap();
      setJustSaved(edits.current === editsSent);
      toast({ title: t("settings.page.saved"), description: successMessage(t, changes) });
    } catch (error: any) {
      // The backend's own reason (row 50); every change stays in the bar.
      const reason = refusalText(error, t("settings.page.saveFailed"));
      setSaveError(reason);
      toast({
        title: t("settings.page.notSaved"),
        description: reason,
        variant: "destructive",
      });
      console.error("Failed to save the co-op settings:", error);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSavePayoutPolicies = async (
    policies: Record<string, number>,
    defaultPolicy: string,
    names: Record<string, PayoutPolicyName>,
  ) => {
    if (busy) return;
    setIsSavingPayoutPolicies(true);
    try {
      // All three keys go in one request: the backend rejects a menu whose default policy is not one
      // of its own keys, and a new policy never stands without its name.
      await setInstanceConfigMutation({
        reassignmentPayoutPolicies: policies,
        reassignmentPayoutPolicyNames: names,
        reassignmentPayoutDefaultPolicy: defaultPolicy,
        basedOnUpdatedAt: data?.updatedAt,
      }).unwrap();
      toast({
        title: t("settings.page.saved"),
        description: t("settings.page.payoutSaved"),
      });
    } catch (error: any) {
      toast({
        title: t("settings.page.notSaved"),
        description: refusalText(error, t("settings.page.payoutSaveFailed")),
        variant: "destructive",
      });
      console.error("Failed to save reassignment payout policies:", error);
    } finally {
      setIsSavingPayoutPolicies(false);
    }
  };

  // The public page being edited, if any, and the text in its editor.
  const [currentView, setCurrentView] = useState<"main" | PublicPage>("main");
  const [pageText, setPageText] = useState("");
  const [isSavingPage, setIsSavingPage] = useState(false);

  const savedPageText = (view: PublicPage) => String(savedDetails[pageOf(view).key] ?? "");
  const openPage = (view: PublicPage) => {
    setPageText(savedPageText(view));
    setCurrentView(view);
  };
  const closePage = () => setCurrentView("main");
  // The button pressed goes away with the list or the editor, so the keyboard moves to the section's heading.
  // In an effect: by then the "Leave without saving?" dialog has let go of the focus.
  const shownView = useRef(currentView);
  useEffect(() => {
    if (shownView.current === currentView) return;
    shownView.current = currentView;
    // A page can finish saving after another section was opened: then the keyboard stays where it is.
    if (open === "public-pages") focusSection(open);
  }, [currentView, open]);
  // The draft of a page stays while another section is open (AC-13), so the menu marks it.
  const pageDirty = currentView !== "main" && pageText !== savedPageText(currentView);

  const handleSavePage = async () => {
    // `details` goes whole, so two saves at once would write each other's old values back.
    if (currentView === "main" || busy) return;
    const page = pageOf(currentView);
    setIsSavingPage(true);
    try {
      // `details` is replaced whole by the backend, so the saved details go with the new text.
      await setInstanceConfigMutation({
        details: { ...savedDetails, [page.key]: pageText.trim() },
        basedOnUpdatedAt: data?.updatedAt,
      } as any).unwrap();
      toast({
        title: t("settings.page.saved"),
        description: t("settings.page.publicPageSaved", { title: t(page.titleKey) }),
      });
      closePage();
    } catch (error: any) {
      toast({
        title: t("settings.page.notSaved"),
        description: refusalText(
          error,
          t("settings.page.publicPageSaveFailed", { title: t(page.titleKey).toLowerCase() }),
        ),
        variant: "destructive",
      });
      console.error(`Failed to save ${page.key}:`, error);
    } finally {
      setIsSavingPage(false);
    }
  };

  // True while the settings are being fetched again (after any save): Save waits, so it never
  // sends a change that has just been saved (row 87 review).
  const refetching = instanceConfigResponse.isFetching;
  // One save at a time on this page: each sends the stamp of the settings it started from (row 399).
  const busy = isSaving || isSavingPage || isSavingPayoutPolicies || refetching;

  const marks = sectionMarks({ changes, blockers, policiesDirty, pageDirty });

  // "Try again" goes away once the settings are here, so the keyboard moves to the section's heading.
  const retried = useRef(false);
  useEffect(() => {
    if (!retried.current || !ready || load.error !== undefined) return;
    retried.current = false;
    // Only when the button took the keyboard's place with it, not when the reader has moved on.
    if (document.activeElement === document.body) focusSection(open);
  }, [ready, load.error, open]);

  const cardProps = { form: edited, set, options, loaded, saved };
  const section = useMemo(() => ({ open }), [open]);

  return (
    // <> and not a <div>: these stay direct children of the flex column below.
    <>
      <PageHeader title={t("settings.page.title")} />

      <div className="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10">
        <SectionMenu open={open} marks={marks} />

        <div className="min-w-0 pb-8">
          {open !== null ? (
            // "#" is the page with no section named: the menu. A link to the page's own address would load
            // it anew and drop every change.
            <a
              href="#"
              className="mb-4 inline-flex min-h-12 items-center gap-2 underline underline-offset-2 lg:hidden"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              {t("settings.page.backToMenu")}
            </a>
          ) : null}

          <LoadNotice
            query={load}
            failed={t("settings.page.loadFailed")}
            onRetry={() => {
              retried.current = true;
            }}
            className="mb-4 max-w-[45rem]"
          />

          {!ready ? (
            load.error === undefined ? (
              <SectionSkeleton open={open} />
            ) : null
          ) : (
            // Every section stays drawn and only the open one shows, so nothing typed in another is lost (AC-5).
            <OpenSectionContext.Provider value={section}>
              <PricingCard {...cardProps} />
              <MatchingCard {...cardProps} />
              <BoxCard {...cardProps} />
              <FairnessCard {...cardProps} />
              <OffersCard {...cardProps} />
              <TwoOrdersCard {...cardProps} />
              <RiderPayCard
                {...cardProps}
                policyEditor={
                  <ReassignmentPayoutPolicyEditor
                    policies={data.reassignmentPayoutPolicies}
                    names={data.reassignmentPayoutPolicyNames}
                    defaultPolicy={data.reassignmentPayoutDefaultPolicy}
                    isSaving={isSavingPayoutPolicies}
                    waiting={busy}
                    onSave={handleSavePayoutPolicies}
                    onDirtyChange={setPoliciesDirty}
                  />
                }
                payoutPolicies={data.reassignmentPayoutPolicies}
                policyNames={policyNames}
              />
              <RemovalReasonsCard {...cardProps} />
              <RestaurantDelaysCard {...cardProps} />
              <ShiftsCard {...cardProps} />
              <TimeWorkedCard {...cardProps} />
              <ReviewRequestsCard {...cardProps} />
              <ServiceAreaCard
                map={
                  <AdminMap
                    key={mapKey}
                    initialGeoJSON={edited.region as any}
                    onUpdate={handleMapUpdate}
                  />
                }
              />
              <InstanceCard {...cardProps} linkLocked={!!savedDetails.link} />
              <PrivacyCard {...cardProps} />
              <PublicPagesCard onEdit={openPage}>
                {currentView !== "main" ? (
                  <PublicPageEditor
                    title={t(pageOf(currentView).titleKey)}
                    value={pageText}
                    dirty={pageDirty}
                    placeholder={t(pageOf(currentView).placeholderKey)}
                    isSaving={busy}
                    onChange={setPageText}
                    onSave={handleSavePage}
                    onCancel={closePage}
                  />
                ) : null}
              </PublicPagesCard>
              <ChangeHistoryCard policyNames={policyNames} />
            </OpenSectionContext.Provider>
          )}
        </div>
      </div>

      {/* Two Saves side by side would mislead, so the bar steps aside while a public page is being edited. */}
      {open === "public-pages" && currentView !== "main" ? null : (
        <SaveBar
          changes={changes}
          blockers={blockers}
          isSaving={busy}
          saveError={saveError}
          onGoTo={goTo}
          onDiscard={handleDiscard}
          onSave={handleSave}
        />
      )}

      {/* Row 399: leaving with something not saved asks first. */}
      <LeaveGuard when={(changes.length > 0 && !justSaved) || policiesDirty || pageDirty} open={open} />
    </>
  );
};

// A flex column, so the save bar reaches the window's foot under a short section.
InstanceConfigurationPage.getLayout = (page: ReactElement) => <DefaultLayout className="flex flex-col">{page}</DefaultLayout>;

export default InstanceConfigurationPage;
