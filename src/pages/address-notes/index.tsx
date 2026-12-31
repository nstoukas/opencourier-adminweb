import React, { useRef, useState } from "react";
import type { ReactElement } from "react";
import type { NextPageWithLayout } from "@/pages/_app";
import { Button, Input } from "@/admin-web-components";
import {
  useGetFlaggedAddressNotesQuery,
  useSearchAddressNotesQuery,
} from "@/api/addressNoteApi";
import { DefaultLayout } from "@/components/layouts/DefaultLayout";
import { ListBody } from "@/components/lists/ListBody";
import { ListPager } from "@/components/lists/ListPager";
import { useListPage, useListPager } from "@/components/lists/useListPage";
import { PageHeader } from "@/components/layouts/PageHeader";
import { AddressNoteRow } from "@/modules/address-notes/AddressNoteRow";
import { useTranslation } from "react-i18next";

const PER_PAGE = 20;

// Spec 0053 (AC-7): riders' notes about places. Flagged notes first, then the notes found by street
// (or coordinates). No filter, count or list by author (value 5). Row 82 review: nothing is listed
// until a street is typed, so the page never pages through every note in town with its author.
const AddressNotesPage: NextPageWithLayout = () => {
  const { t } = useTranslation();
  const [typed, setTyped] = useState("");
  const searchInput = useRef<HTMLInputElement>(null);
  // A deleted or dismissed note takes its pressed button with it, so the focus moves to its list's heading.
  const flaggedHeading = useRef<HTMLHeadingElement>(null);
  const findHeading = useRef<HTMLHeadingElement>(null);
  const [search, setSearch] = useState("");
  const list = useListPage(search, PER_PAGE);
  const flaggedQuery = useGetFlaggedAddressNotesQuery();
  // `skip` keeps RTK Query from asking at all while no street has been typed.
  const searchQuery = useSearchAddressNotesQuery(
    { search, page: list.page, perPage: list.perPage },
    { skip: search === "" }
  );
  // `currentData` is undefined while a new page or search loads, so "loaded" means it is defined.
  const flaggedData = flaggedQuery.currentData;
  const searchData = searchQuery.currentData;

  const pager = useListPager(list, searchData?.total);

  const runSearch = (event: React.FormEvent) => {
    event.preventDefault();
    setSearch(typed.trim());
  };
  // Back to the empty page. The list never asks with an empty search: the server would answer with every note in town.
  const clearSearch = () => {
    setTyped("");
    setSearch("");
    // The list goes, and typing another street is the next step.
    searchInput.current?.focus();
  };

  return (
    <>
      <PageHeader
        title={t("addressNotes.page.title")}
        description={t("addressNotes.page.description")}
      />
      <div className="flex flex-col gap-6">
        <section
          className="flex flex-col gap-3"
          aria-labelledby="flagged-notes"
        >
          <h2
            id="flagged-notes"
            ref={flaggedHeading}
            // -1: the code can focus it, the Tab key passes it by.
            tabIndex={-1}
            className="text-base font-semibold focus:outline-none"
          >
            {t("addressNotes.page.flaggedHeading")}
          </h2>
          <ListBody
            query={flaggedQuery}
            label={t("addressNotes.page.flaggedHeading")}
            isEmpty={flaggedData?.length === 0}
            empty={t("addressNotes.page.noFlagged")}
            failed={t("addressNotes.page.flaggedFailed")}
          >
            <div className="flex flex-col gap-3">
              {flaggedData?.map((note) => (
                <AddressNoteRow
                  key={note.id}
                  note={note}
                  onDeleted={() => flaggedHeading.current?.focus({ preventScroll: true })}
                  onDismissed={() => flaggedHeading.current?.focus({ preventScroll: true })}
                />
              ))}
            </div>
          </ListBody>
        </section>

        <section className="flex flex-col gap-3" aria-labelledby="all-notes">
          <h2
            id="all-notes"
            ref={findHeading}
            tabIndex={-1}
            className="text-base font-semibold focus:outline-none"
          >
            {t("addressNotes.page.findHeading")}
          </h2>
          <form
            className="flex gap-2 max-w-xl"
            onSubmit={runSearch}
            role="search"
          >
            <Input
              ref={searchInput}
              className="max-md:h-12"
              aria-label={t("addressNotes.page.searchLabel")}
              placeholder={t("addressNotes.page.searchLabel")}
              value={typed}
              maxLength={100}
              onChange={(event) => setTyped(event.target.value)}
            />
            <Button type="submit" variant="outline" className="max-md:min-h-12">
              {t("common.search")}
            </Button>
          </form>
          {search === "" ? (
            <p className="text-sm text-muted-foreground">
              {t("addressNotes.page.typePrompt")}
            </p>
          ) : (
            <ListBody
              query={searchQuery}
              label={t("addressNotes.page.findHeading")}
              isEmpty={searchData?.data.length === 0}
              empty={t("components.list.noMatch")}
              failed={t("addressNotes.page.searchFailed")}
              onClearFilters={clearSearch}
            >
              <div className="flex flex-col gap-3">
                {searchData?.data.map((note) => (
                  <AddressNoteRow
                    key={note.id}
                    note={note}
                    onDeleted={() => findHeading.current?.focus({ preventScroll: true })}
                  />
                ))}
              </div>
            </ListBody>
          )}
          {search === "" ? null : <ListPager pager={pager} />}
        </section>
      </div>
    </>
  );
};

AddressNotesPage.getLayout = (page: ReactElement) => <DefaultLayout>{page}</DefaultLayout>;

export default AddressNotesPage;
