import React from "react";
import { render, screen, within } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { OfferReasonsCard } from "./OfferReasonsCard";
import { FairnessCard } from "../../instance-config/cards/SettingsCards";
import { EMPTY_FORM, type SettingsForm } from "../../instance-config/settingsDiff";
import {
  DeliveryAdminDtoFromJSON,
  type OfferReasonAdmin,
} from "../../../backend-admin-sdk/src/models/DeliveryAdminDto";
import { createI18n } from "../../../i18n/createI18n";
import { deliveries as enDeliveries } from "../../../i18n/resources/en/deliveries";
import { deliveries as elDeliveries } from "../../../i18n/resources/el/deliveries";
import { settings as enSettings } from "../../../i18n/resources/en/settings";
import { settings as elSettings } from "../../../i18n/resources/el/settings";

// Row 255: the admin labels hook asks the backend through RTK Query; here no admin is named, so ids show as before.
jest.mock('../../../hooks/useAdminLabels', () => ({ useAdminLabels: () => () => null }))

// Binding value 5 (row 258): no rating or score words shown to readers in English or Greek.
const BANNED_RATING_WORDS = /score|rating|βαθμολογ|σκορ/i;

// Walks a nested translation object and returns each leaf string with its dotted key path.
// We test the shown string values, never the code-only key names (like `score`).
function collectStringValues(
  node: unknown,
  prefix = ""
): Array<{ path: string; value: string }> {
  if (typeof node === "string") {
    return [{ path: prefix, value: node }];
  }
  if (!node || typeof node !== "object") {
    return [];
  }
  return Object.entries(node).flatMap(([key, child]) =>
    collectStringValues(child, prefix ? `${prefix}.${key}` : key)
  );
}

// Strips i18next interpolation placeholders like `{{score}}` so only reader-visible words are tested.
function visibleTemplateText(template: string): string {
  return template.replace(/\{\{[^}]+\}\}/g, "");
}

// Scope row 258 ("The offer reasons card avoids rating words", binding value 5):
// The matcher's per-offer number is "Matching cost" in English and «Κόστος αντιστοίχισης» in Greek
// everywhere it appears (chosen rider line, candidates table caption & column, and Instance configuration
// fairness hints), with the same order and figures as the API returned.
describe("OfferReasonsCard neutral wording (row 258, value 5)", () => {
  const en = createI18n("en");
  const el = createI18n("el");

  const courierNames = new Map<string, string>([
    ["c-101", "Dimitris V."],
    ["c-102", "Eleni K."],
    ["c-103", "Nikos P."],
  ]);

  const fairnessOffer: OfferReasonAdmin = {
    id: "reason-neutral-1",
    deliveryEventId: "evt-neutral-1",
    courierId: "c-101",
    strategy: "FAIRNESS",
    weights: { roadTime: 50, earnings: 30, waiting: 20, shift: 15 },
    values: {
      roadSeconds: 245,
      roadEstimated: false,
      centsPerHour: 840,
      earningsAssumed: false,
      earningsEqual: false,
      waitingSeconds: 900,
      onShift: true,
    },
    score: 0.42,
    candidateCount: 3,
    ridersInRange: 5,
    candidates: [
      {
        courierId: "c-101",
        roadSeconds: 245,
        roadEstimated: false,
        centsPerHour: 840,
        earningsAssumed: false,
        earningsEqual: false,
        waitingSeconds: 900,
        onShift: true,
        score: 0.42,
      },
      {
        courierId: "c-102",
        roadSeconds: 310,
        roadEstimated: true,
        centsPerHour: 950,
        earningsAssumed: true,
        earningsEqual: false,
        waitingSeconds: 600,
        onShift: false,
        score: 0.615,
      },
      {
        courierId: "c-103",
        roadSeconds: 480,
        roadEstimated: false,
        centsPerHour: 1200,
        earningsAssumed: false,
        earningsEqual: false,
        waitingSeconds: 180,
        onShift: false,
        score: 0.9,
      },
    ],
    kind: "SINGLE",
    createdAt: "2026-12-12T10:00:00.000Z",
  };

  describe("English rendering (en)", () => {
    it('shows "Matching cost" on the chosen rider line, candidates caption, and last column header', () => {
      render(
        <I18nextProvider i18n={en}>
          <OfferReasonsCard
            reasons={[fairnessOffer]}
            courierNameById={courierNames}
          />
        </I18nextProvider>
      );

      // (a) Chosen rider's line
      expect(
        screen.getByText("Matching cost 0.420, lowest of 3 compared (5 in range)")
      ).toBeInTheDocument();

      // (b) Candidates table caption
      const table = screen.getByRole("table");
      const caption = table.querySelector("caption");
      expect(caption).not.toBeNull();
      expect(caption?.textContent).toBe(
        "Riders compared for this offer, lowest matching cost first"
      );

      // (c) Candidates table column header (stays the last column)
      const headers = within(table)
        .getAllByRole("columnheader")
        .map((th) => th.textContent);
      expect(headers[headers.length - 1]).toBe("Matching cost");
      expect(headers).not.toContain("Score");
    });

    it("keeps candidate order (lowest cost first) and exact API figures in English", () => {
      render(
        <I18nextProvider i18n={en}>
          <OfferReasonsCard
            reasons={[fairnessOffer]}
            courierNameById={courierNames}
          />
        </I18nextProvider>
      );

      const table = screen.getByRole("table");
      const bodyRows = within(table).getAllByRole("row").slice(1);
      expect(bodyRows).toHaveLength(3);

      // Row headers preserve the API order, with the lowest-cost rider marked (offered).
      const rowLabels = bodyRows.map((row) => row.children[0]?.textContent);
      expect(rowLabels).toEqual([
        "Dimitris V. (offered)",
        "Eleni K.",
        "Nikos P.",
      ]);

      // Last cell of each row carries the exact 3-decimal figure returned by the API.
      const costCells = bodyRows.map(
        (row) => row.children[row.children.length - 1]?.textContent
      );
      expect(costCells).toEqual(["0.420", "0.615", "0.900"]);
    });
  });

  describe("Greek rendering (el)", () => {
    it("shows «Κόστος αντιστοίχισης» on the chosen rider line, candidates caption, and last column header", () => {
      render(
        <I18nextProvider i18n={el}>
          <OfferReasonsCard
            reasons={[fairnessOffer]}
            courierNameById={courierNames}
          />
        </I18nextProvider>
      );

      // (a) Chosen rider's line (Greek decimal comma and neutral gender agreement)
      expect(
        screen.getByText(
          "Κόστος αντιστοίχισης 0,420, το χαμηλότερο από 3 που συγκρίθηκαν (5 εντός εμβέλειας)"
        )
      ).toBeInTheDocument();

      // (b) Candidates table caption
      const table = screen.getByRole("table");
      const caption = table.querySelector("caption");
      expect(caption).not.toBeNull();
      expect(caption?.textContent).toBe(
        "Διανομείς που συγκρίθηκαν για αυτή την πρόταση, με το χαμηλότερο κόστος αντιστοίχισης πρώτα"
      );

      // (c) Candidates table column header (stays the last column)
      const headers = within(table)
        .getAllByRole("columnheader")
        .map((th) => th.textContent);
      expect(headers[headers.length - 1]).toBe("Κόστος αντιστοίχισης");
      expect(headers).not.toContain("Βαθμολογία");
    });

    it("keeps candidate order (lowest cost first) and exact API figures with Greek decimal commas", () => {
      render(
        <I18nextProvider i18n={el}>
          <OfferReasonsCard
            reasons={[fairnessOffer]}
            courierNameById={courierNames}
          />
        </I18nextProvider>
      );

      const table = screen.getByRole("table");
      const bodyRows = within(table).getAllByRole("row").slice(1);
      expect(bodyRows).toHaveLength(3);

      const rowLabels = bodyRows.map((row) => row.children[0]?.textContent);
      expect(rowLabels).toEqual([
        "Dimitris V. (του προτάθηκε)",
        "Eleni K.",
        "Nikos P.",
      ]);

      const costCells = bodyRows.map(
        (row) => row.children[row.children.length - 1]?.textContent
      );
      expect(costCells).toEqual(["0,420", "0,615", "0,900"]);
    });
  });

  describe("edge cases and API field preservation", () => {
    it("formats zero as 0.000 / 0,000 and null or non-finite values as an em-dash while keeping the neutral term", () => {
      const candidates = fairnessOffer.candidates ?? [];
      const zeroOffer: OfferReasonAdmin = {
        ...fairnessOffer,
        id: "reason-zero",
        score: 0,
        candidateCount: 2,
        ridersInRange: 2,
        candidates: [
          { ...candidates[0], score: 0 },
          { ...candidates[1], score: null },
        ],
      };

      const { rerender } = render(
        <I18nextProvider i18n={en}>
          <OfferReasonsCard
            reasons={[zeroOffer]}
            courierNameById={courierNames}
          />
        </I18nextProvider>
      );

      expect(
        screen.getByText("Matching cost 0.000, lowest of 2 compared (2 in range)")
      ).toBeInTheDocument();
      const enRows = within(screen.getByRole("table")).getAllByRole("row").slice(1);
      expect(enRows[0]?.lastElementChild?.textContent).toBe("0.000");
      expect(enRows[1]?.lastElementChild?.textContent).toBe("—");

      // Null score on the chosen rider line renders an em-dash in Greek as well.
      const nullScoreOffer: OfferReasonAdmin = {
        ...zeroOffer,
        id: "reason-null",
        score: null,
      };

      rerender(
        <I18nextProvider i18n={el}>
          <OfferReasonsCard
            reasons={[nullScoreOffer]}
            courierNameById={courierNames}
          />
        </I18nextProvider>
      );

      expect(
        screen.getByText(
          "Κόστος αντιστοίχισης —, το χαμηλότερο από 2 που συγκρίθηκαν (2 εντός εμβέλειας)"
        )
      ).toBeInTheDocument();
      const elRows = within(screen.getByRole("table")).getAllByRole("row").slice(1);
      expect(elRows[0]?.lastElementChild?.textContent).toBe("0,000");
      expect(elRows[1]?.lastElementChild?.textContent).toBe("—");
    });

    it("keeps the code-only API field name `score` when parsing DeliveryAdminDtoFromJSON and renders it as Matching cost", () => {
      const parsed = DeliveryAdminDtoFromJSON({
        id: "del-row-258",
        status: "ASSIGNING_COURIER",
        createdAt: "2026-12-12T10:00:00.000Z",
        pickupLocation: { id: "loc-1", latitude: 39.36, longitude: 22.94, streetAddress: ["A"] },
        dropoffLocation: { id: "loc-2", latitude: 39.37, longitude: 22.95, streetAddress: ["B"] },
        offerReasons: [fairnessOffer],
      });

      expect(parsed.offerReasons?.[0]?.score).toBe(0.42);
      expect(parsed.offerReasons?.[0]?.candidates?.[0]?.score).toBe(0.42);

      render(
        <I18nextProvider i18n={en}>
          <OfferReasonsCard
            reasons={parsed.offerReasons}
            courierNameById={courierNames}
          />
        </I18nextProvider>
      );

      expect(
        screen.getByText("Matching cost 0.420, lowest of 3 compared (5 in range)")
      ).toBeInTheDocument();
    });
  });

  describe("Instance configuration fairness hints (both languages)", () => {
    const form: SettingsForm = {
      ...EMPTY_FORM,
      fairnessWeightRoadTime: "50",
      fairnessWeightEarnings: "30",
      fairnessWeightWaiting: "20",
      fairnessWeightShift: "15",
      fairnessCandidateLimit: "10",
      fairnessMinOnlineMinutes: "30",
    };
    const dummyOptions = {
      currency: ["EUR"],
      distanceUnit: ["KILOMETERS"],
      quoteCalculationType: ["BY_DISTANCE"],
      courierMatcherType: ["FAIRNESS"],
    };

    it('renders "matching cost" (never "score") in FairnessCard description and shift hint in English', () => {
      const { container } = render(
        <I18nextProvider i18n={en}>
          <FairnessCard
            form={form}
            set={jest.fn()}
            options={dummyOptions as never}
            loaded={true}
          />
        </I18nextProvider>
      );

      expect(
        screen.getByText(/each offer goes to the rider with the lowest matching cost/i)
      ).toBeInTheDocument();
      expect(
        screen.getByText(/moves the matching cost by the same amount every time/i)
      ).toBeInTheDocument();
      expect(container.textContent ?? "").not.toMatch(BANNED_RATING_WORDS);
    });

    it("renders «κόστος αντιστοίχισης» (never «βαθμολογία») in FairnessCard description and shift hint in Greek", () => {
      const { container } = render(
        <I18nextProvider i18n={el}>
          <FairnessCard
            form={form}
            set={jest.fn()}
            options={dummyOptions as never}
            loaded={true}
          />
        </I18nextProvider>
      );

      expect(
        screen.getByText(/με το χαμηλότερο κόστος αντιστοίχισης/i)
      ).toBeInTheDocument();
      expect(
        screen.getByText(/αλλάζει το κόστος αντιστοίχισης κατά το ίδιο κάθε φορά/i)
      ).toBeInTheDocument();
      expect(container.textContent ?? "").not.toMatch(BANNED_RATING_WORDS);
    });
  });

  describe("Value 5 guard: no score or rating words anywhere in rendered card or translation strings", () => {
    // Representative offers across every strategy and kind so every card branch is rendered.
    const allOfferKinds: OfferReasonAdmin[] = [
      fairnessOffer,
      {
        ...fairnessOffer,
        id: "reason-stack",
        kind: "STACK",
        values: {
          ...fairnessOffer.values,
          partnerDeliveryId: "del-partner-222222",
          sequence: [
            { deliveryId: "del-this-111111", stop: "PICKUP" },
            { deliveryId: "del-partner-222222", stop: "DROPOFF" },
          ],
          delaySeconds: { "del-this-111111": 60 },
        },
        candidates: null,
      },
      {
        ...fairnessOffer,
        id: "reason-addon",
        kind: "ADD_ON",
        values: {
          currentDeliveryId: "del-job-333333",
          extraKm: 1.2,
          extraMinutes: 4,
          carryingFood: true,
          freeRiderFound: false,
        },
        score: null,
        candidates: null,
      },
      {
        ...fairnessOffer,
        id: "reason-nearest",
        strategy: "NEAREST_COURIER",
        weights: null,
        values: { straightMetres: 400, roadSeconds: 120 },
        score: null,
        candidates: null,
        leftOutNoRecentPosition: 2,
      },
      {
        ...fairnessOffer,
        id: "reason-seniority",
        strategy: "COURIER_SENIORITY",
        weights: null,
        values: { memberSince: "2025-06-15T00:00:00.000Z" },
        score: null,
        candidates: null,
      },
      {
        ...fairnessOffer,
        id: "reason-admin",
        strategy: "ADMIN",
        weights: null,
        values: { adminUserId: "usr-admin-1" },
        score: null,
        candidates: null,
      },
      {
        ...fairnessOffer,
        id: "reason-static",
        strategy: "STATIC",
        weights: null,
        values: {},
        score: null,
        candidates: null,
      },
    ];

    it("no rendered text of OfferReasonsCard matches /score|rating|βαθμολογ|σκορ/i in English or Greek", () => {
      for (const instance of [en, el]) {
        const { container, unmount } = render(
          <I18nextProvider i18n={instance}>
            <OfferReasonsCard
              reasons={allOfferKinds}
              courierNameById={courierNames}
            />
          </I18nextProvider>
        );
        const text = container.textContent ?? "";
        expect(text.length).toBeGreaterThan(0);
        expect(text).not.toMatch(BANNED_RATING_WORDS);
        unmount();
      }
    });

    it("no translation value under offerReasons or settings.fairness matches /score|rating|βαθμολογ|σκορ/i in either language", () => {
      const checkedGroups = [
        { label: "en.deliveries.offerReasons", obj: enDeliveries.offerReasons },
        { label: "el.deliveries.offerReasons", obj: elDeliveries.offerReasons },
        { label: "en.settings.fairness", obj: enSettings.fairness },
        { label: "el.settings.fairness", obj: elSettings.fairness },
      ];

      const violations: string[] = [];
      for (const group of checkedGroups) {
        const entries = collectStringValues(group.obj, group.label);
        expect(entries.length).toBeGreaterThan(0);
        for (const entry of entries) {
          const shown = visibleTemplateText(entry.value);
          if (BANNED_RATING_WORDS.test(shown)) {
            violations.push(`${entry.path}: "${entry.value}"`);
          }
        }
      }
      expect(violations).toEqual([]);
    });

    it("proves the banned-word pattern catches English and Greek rating/score words", () => {
      const bannedSamples = [
        "Score 0.420, lowest of 3 compared (5 in range)",
        "Riders compared for this offer, lowest score first",
        "Score",
        "Rider rating",
        "Βαθμολογία",
        "κάθε πρόταση πηγαίνει στη χαμηλότερη βαθμολογία",
        "σκορ διανομέα",
      ];

      for (const sample of bannedSamples) {
        expect(BANNED_RATING_WORDS.test(sample)).toBe(true);
      }

      // Neutral terms pass the pattern.
      expect(BANNED_RATING_WORDS.test("Matching cost 0.420")).toBe(false);
      expect(BANNED_RATING_WORDS.test("Κόστος αντιστοίχισης 0,420")).toBe(false);
    });
  });
});
