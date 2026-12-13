import React from "react";
import { render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { I18nextProvider } from "react-i18next";
import { createI18n } from "../../../i18n/createI18n";
import { makeStore } from "../../../redux/store";
import { prepareAdminSdk } from "../../../api";
import type { OfferReasonAdmin } from "../../../backend-admin-sdk/src/models/DeliveryAdminDto";
import { OfferReasonsCard, reasonLines } from "./OfferReasonsCard";
import type { Formats } from "../../../i18n/useFormat";

// Row 255 (Done when: "people named"): a hand offer's reason names the admin by label, and keeps the end of
// their id while the label loads or when the backend does not name it. The labels come through the real hook
// and store; only the SDK under them is replaced.
jest.mock("../../../api", () => {
  const actual = jest.requireActual("../../../api");
  return { ...actual, prepareAdminSdk: jest.fn() };
});
const mockPrepareAdminSdk = prepareAdminSdk as jest.Mock;

const adminReason = (adminUserId: string, id = "reason-adm"): OfferReasonAdmin => ({
  id,
  deliveryEventId: `evt-${id}`,
  courierId: "c-101",
  strategy: "ADMIN",
  weights: null,
  values: { adminUserId },
  score: null,
  candidateCount: 1,
  ridersInRange: 1,
  candidates: null,
  kind: "SINGLE",
  createdAt: "2026-11-20T11:00:00.000Z",
});

describe("OfferReasonsCard names the admin of a hand offer (row 255)", () => {
  const getAdminLabels = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockPrepareAdminSdk.mockReturnValue({ adminLabels: () => ({ getAdminLabels }) });
    getAdminLabels.mockResolvedValue([{ id: "usr-admin-1", label: "dispatch@coop.gr" }]);
  });

  function renderIn(language: "en" | "el", reasons: OfferReasonAdmin[]) {
    return render(
      <Provider store={makeStore()}>
        <I18nextProvider i18n={createI18n(language)}>
          <OfferReasonsCard reasons={reasons} courierNameById={new Map([["c-101", "Ana P."]])} />
        </I18nextProvider>
      </Provider>,
    );
  }

  it("in English: \"Admin user dispatch@coop.gr\"; an unknown admin keeps the end of the id", async () => {
    renderIn("en", [adminReason("usr-admin-1"), adminReason("usr-other-99", "reason-2")]);
    expect(await screen.findByText("Admin user dispatch@coop.gr")).toBeInTheDocument();
    expect(screen.getByText("Admin user her-99")).toBeInTheDocument();
    expect(screen.queryByText("Admin user dmin-1")).toBeNull();
    expect(getAdminLabels).toHaveBeenCalledWith(["usr-admin-1", "usr-other-99"]);
  });

  it("in Greek: \"Διαχειριστής dispatch@coop.gr\"", async () => {
    renderIn("el", [adminReason("usr-admin-1")]);
    expect(await screen.findByText("Διαχειριστής dispatch@coop.gr")).toBeInTheDocument();
  });

  it("while the label loads, the end of the id, as before", () => {
    getAdminLabels.mockReturnValue(new Promise(() => undefined));
    renderIn("en", [adminReason("usr-admin-1")]);
    expect(screen.getByText("Admin user dmin-1")).toBeInTheDocument();
  });

  it("reasonLines takes the lookup, and without one keeps the end of the id", () => {
    const t = createI18n("en").t;
    // The ADMIN lines use no date, money or number, so no formats are needed.
    const f = {} as Formats;
    expect(reasonLines(adminReason("usr-admin-1"), t, f, () => "dispatch@coop.gr")).toEqual([
      "Admin user dispatch@coop.gr",
    ]);
    expect(reasonLines(adminReason("usr-admin-1"), t, f)).toEqual(["Admin user dmin-1"]);
  });
});
