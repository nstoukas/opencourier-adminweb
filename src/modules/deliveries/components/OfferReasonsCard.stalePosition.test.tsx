import React from "react";
import { render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { OfferReasonsCard, stalePositionLines } from "./OfferReasonsCard";
import {
  DeliveryAdminDtoFromJSON,
  type OfferReasonAdmin,
} from "../../../backend-admin-sdk/src/models/DeliveryAdminDto";
import { createI18n } from "../../../i18n/createI18n";

// Row 255: the admin labels hook asks the backend through RTK Query; here no admin is named, so ids show as before.
jest.mock('../../../hooks/useAdminLabels', () => ({ useAdminLabels: () => () => null }))

const en = createI18n("en");
const el = createI18n("el");

// Spec 0066 (row 209, AC-3, Value 5): each automatic offer reason carries only a count
// (`leftOutNoRecentPosition`) of riders in range passed over for an old position.
describe("OfferReasonsCard and stalePositionLines (spec 0066, AC-3, Value 5)", () => {
  const courierNames = new Map<string, string>([
    ["c-101", "Dimitris V."],
    ["c-102", "Eleni K."],
  ]);

  const baseReason: OfferReasonAdmin = {
    id: "reason-stale-1",
    deliveryEventId: "evt-stale-1",
    courierId: "c-101",
    strategy: "NEAREST_COURIER",
    weights: null,
    values: {
      straightMetres: 400,
      roadSeconds: 180,
    },
    score: null,
    candidateCount: 1,
    ridersInRange: 3,
    candidates: null,
    kind: "SINGLE",
    createdAt: "2026-12-04T10:15:00.000Z",
  };

  describe("stalePositionLines helper", () => {
    it('returns plural English line when leftOutNoRecentPosition > 1', () => {
      expect(stalePositionLines({ ...baseReason, leftOutNoRecentPosition: 2 }, en.t)).toEqual([
        "No recent position: 2 riders in range left out",
      ]);
      expect(stalePositionLines({ ...baseReason, leftOutNoRecentPosition: 5 }, en.t)).toEqual([
        "No recent position: 5 riders in range left out",
      ]);
    });

    it('returns singular English line when leftOutNoRecentPosition is 1', () => {
      expect(stalePositionLines({ ...baseReason, leftOutNoRecentPosition: 1 }, en.t)).toEqual([
        "No recent position: 1 rider in range left out",
      ]);
    });

    it("returns Greek plural and singular lines with «εντός εμβέλειας»", () => {
      expect(stalePositionLines({ ...baseReason, leftOutNoRecentPosition: 2 }, el.t)).toEqual([
        "Χωρίς πρόσφατη θέση: 2 διανομείς εντός εμβέλειας παραλείφθηκαν",
      ]);
      expect(stalePositionLines({ ...baseReason, leftOutNoRecentPosition: 1 }, el.t)).toEqual([
        "Χωρίς πρόσφατη θέση: 1 διανομέας εντός εμβέλειας παραλείφθηκε",
      ]);
    });

    it("returns an empty list when leftOutNoRecentPosition is 0", () => {
      expect(stalePositionLines({ ...baseReason, leftOutNoRecentPosition: 0 }, en.t)).toEqual([]);
      expect(stalePositionLines({ ...baseReason, leftOutNoRecentPosition: 0 }, el.t)).toEqual([]);
    });

    it("returns an empty list when leftOutNoRecentPosition is missing (older server)", () => {
      // Older backend responses omit the field altogether.
      expect(stalePositionLines(baseReason, en.t)).toEqual([]);
    });

    it("returns an empty list for negative numbers, NaN, and non-numbers", () => {
      const badValues: unknown[] = [-1, -5, NaN, null, "2", "1", true, {}];
      for (const bad of badValues) {
        expect(
          stalePositionLines({ ...baseReason, leftOutNoRecentPosition: bad as any }, en.t)
        ).toEqual([]);
      }
    });

    it("Value 5: the line contains only the count — no rider name, id, or time", () => {
      const reasonWithExtraData: OfferReasonAdmin = {
        ...baseReason,
        courierId: "courier-secret-999",
        createdAt: "2026-12-04T10:15:00.000Z",
        leftOutNoRecentPosition: 2,
      };
      const [lineEn] = stalePositionLines(reasonWithExtraData, en.t);
      const [lineEl] = stalePositionLines(reasonWithExtraData, el.t);

      for (const line of [lineEn, lineEl]) {
        expect(line).toBeDefined();
        expect(line).not.toContain("Dimitris");
        expect(line).not.toContain("Eleni");
        expect(line).not.toContain("courier-secret-999");
        expect(line).not.toContain("c-101");
        expect(line).not.toMatch(/\d{2}:\d{2}/);
        expect(line).not.toContain("2026");
      }
    });
  });

  describe("OfferReasonsCard rendering", () => {
    it("renders the English plural and singular lines when leftOutNoRecentPosition > 0", () => {
      const { rerender } = render(
        <I18nextProvider i18n={en}>
          <OfferReasonsCard
            reasons={[{ ...baseReason, leftOutNoRecentPosition: 2 }]}
            courierNameById={courierNames}
          />
        </I18nextProvider>
      );
      const pluralItem = screen.getByText("No recent position: 2 riders in range left out");
      expect(pluralItem).toBeInTheDocument();
      // Value 5: the list item itself carries only the count sentence, no rider name, id, or time.
      expect(pluralItem.textContent).toBe("No recent position: 2 riders in range left out");

      rerender(
        <I18nextProvider i18n={en}>
          <OfferReasonsCard
            reasons={[{ ...baseReason, leftOutNoRecentPosition: 1 }]}
            courierNameById={courierNames}
          />
        </I18nextProvider>
      );
      expect(screen.getByText("No recent position: 1 rider in range left out")).toBeInTheDocument();
    });

    it("renders the Greek plural and singular lines when leftOutNoRecentPosition > 0", () => {
      const { rerender } = render(
        <I18nextProvider i18n={el}>
          <OfferReasonsCard
            reasons={[{ ...baseReason, leftOutNoRecentPosition: 3 }]}
            courierNameById={courierNames}
          />
        </I18nextProvider>
      );
      expect(
        screen.getByText("Χωρίς πρόσφατη θέση: 3 διανομείς εντός εμβέλειας παραλείφθηκαν")
      ).toBeInTheDocument();

      rerender(
        <I18nextProvider i18n={el}>
          <OfferReasonsCard
            reasons={[{ ...baseReason, leftOutNoRecentPosition: 1 }]}
            courierNameById={courierNames}
          />
        </I18nextProvider>
      );
      expect(
        screen.getByText("Χωρίς πρόσφατη θέση: 1 διανομέας εντός εμβέλειας παραλείφθηκε")
      ).toBeInTheDocument();
    });

    it("omits the line when leftOutNoRecentPosition is 0 or absent", () => {
      const { rerender } = render(
        <I18nextProvider i18n={en}>
          <OfferReasonsCard
            reasons={[{ ...baseReason, leftOutNoRecentPosition: 0 }]}
            courierNameById={courierNames}
          />
        </I18nextProvider>
      );
      expect(screen.queryByText(/No recent position/i)).toBeNull();

      rerender(
        <I18nextProvider i18n={en}>
          <OfferReasonsCard reasons={[baseReason]} courierNameById={courierNames} />
        </I18nextProvider>
      );
      expect(screen.queryByText(/No recent position/i)).toBeNull();
    });

    it("DeliveryAdminDtoFromJSON preserves leftOutNoRecentPosition on offerReasons (and tolerates its absence)", () => {
      const baseDeliveryJson = {
        id: "del-1",
        status: "ASSIGNING_COURIER",
        createdAt: "2026-12-04T10:15:00.000Z",
        pickupLocation: { id: "loc-1", latitude: 39.36, longitude: 22.94, streetAddress: ["A"] },
        dropoffLocation: { id: "loc-2", latitude: 39.37, longitude: 22.95, streetAddress: ["B"] },
      };

      const withCount = DeliveryAdminDtoFromJSON({
        ...baseDeliveryJson,
        offerReasons: [{ ...baseReason, leftOutNoRecentPosition: 2 }],
      });
      expect(withCount.offerReasons?.[0]?.leftOutNoRecentPosition).toBe(2);

      const withoutCount = DeliveryAdminDtoFromJSON({
        ...baseDeliveryJson,
        offerReasons: [baseReason],
      });
      expect(withoutCount.offerReasons?.[0]?.leftOutNoRecentPosition).toBeUndefined();
    });
  });
});
