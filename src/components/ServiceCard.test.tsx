/**
 * SVC-485 / SVC-544: where ServiceCard puts the price, the status and the
 * picture. A price (or the catalogue fallback) sits at the foot of the left
 * text column (SVC-544 moved it from above ADD). "No pros online right now" /
 * "Coming soon" sits on its own row under the main row. The right column is
 * the 80 px picture with ADD overlapping its bottom edge.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { API_ServiceFromPrice } from "@/hooks/useApi";
import type { Service } from "@/lib/mock-data";

const h = vi.hoisted(() => ({
  rows: undefined as API_ServiceFromPrice[] | undefined,
  tap: vi.fn(),
  openService: vi.fn(),
}));

vi.mock("@/hooks/useTilePoint", () => ({ useTilePoint: () => ({ lat: 12.97, lng: 77.59 }) }));
vi.mock("@/hooks/useApi", () => ({ useFromPrices: () => ({ data: h.rows }) }));
vi.mock("@/hooks/useTileComingSoonTap", () => ({ useTileComingSoonTap: () => h.tap }));
vi.mock("@/lib/service-sheet-context", () => ({
  useServiceSheet: () => ({ openService: h.openService }),
}));
vi.mock("@/components/service/QuickAddButton", () => ({
  QuickAddButton: () => <button type="button">ADD</button>,
}));

import { ServiceCard } from "@/components/ServiceCard";

const SERVICE: Service = {
  id: "svc-1",
  name: "Ceiling fan installation",
  categoryId: "c1",
  categoryName: "Electrician",
  description: "Fit a fan",
  price: 499,
  payout: 0,
  duration: "60 mins",
  variants: [],
};

function renderCard() {
  const { container } = render(<ServiceCard service={SERVICE} />);
  const card = screen.getByRole("button", { name: /ceiling fan installation/i });
  const left = container.querySelector<HTMLElement>('[data-card-column="left"]')!;
  const right = container.querySelector<HTMLElement>('[data-card-column="right"]')!;
  const labels = container.querySelectorAll<HTMLElement>("[data-tile-price]");
  return { card, left, right, labels };
}

beforeEach(() => {
  vi.clearAllMocks();
  h.rows = undefined;
});

describe("ServiceCard price and status placement", () => {
  // FAILURE CAUGHT (SVC-544): the price drifting back above ADD, where the
  // 80 px picture now sits.
  it("price: 'from ₹X' at the foot of the left column; ADD under the picture", () => {
    h.rows = [{ service_id: "svc-1", from_price: 2249, served: true, variants: [] }];
    const { left, right, labels } = renderCard();
    expect(labels).toHaveLength(1);
    expect(labels[0]).toHaveAttribute("data-tile-price", "price");
    expect(left).toContainElement(labels[0]);
    expect(right).not.toContainElement(labels[0]);
    expect(labels[0].textContent).toBe("from ₹2,249");
    expect(right.firstElementChild!.querySelector("[data-media-thumb]")).not.toBeNull();
    expect(right.lastElementChild).toHaveTextContent("ADD");
  });

  it("fallback (no data): 'from ₹catalogue' in the left column", () => {
    h.rows = [];
    const { left, labels } = renderCard();
    expect(labels).toHaveLength(1);
    expect(left).toContainElement(labels[0]);
    expect(labels[0].textContent).toBe("from ₹499");
  });

  it.each([
    { state: "offline", served: true, kind: "offline", text: "No pros online right now" },
    { state: "coming soon", served: false, kind: "coming-soon", text: "Coming soon" },
  ])(
    "$state: the status sits in its own row, the right column is the picture and ADD",
    ({ served, kind, text }) => {
      h.rows = [{ service_id: "svc-1", from_price: null, served, variants: [] }];
      const { card, right, labels } = renderCard();
      expect(labels).toHaveLength(1);
      const status = labels[0];
      expect(status).toHaveAttribute("data-tile-price", kind);
      expect(status).toHaveTextContent(text);
      // Not in the right column; its own row, right after the main row.
      expect(right).not.toContainElement(status);
      expect(status.parentElement).toBe(card);
      expect(card.children[0].nextElementSibling).toBe(status);
      expect(right.children).toHaveLength(2);
      expect(right).toHaveTextContent(/^ADD$/);
    },
  );

  it("a card tap fires the coming-soon tap once and opens the sheet", async () => {
    h.rows = [{ service_id: "svc-1", from_price: null, served: false, variants: [] }];
    const { card } = renderCard();
    await userEvent.click(card);
    expect(h.tap).toHaveBeenCalledTimes(1);
    expect(h.openService).toHaveBeenCalledWith("svc-1");
  });

  it("a tap on the status line goes through the card", async () => {
    h.rows = [{ service_id: "svc-1", from_price: null, served: true, variants: [] }];
    renderCard();
    await userEvent.click(screen.getByText("No pros online right now"));
    expect(h.tap).toHaveBeenCalledTimes(1);
    expect(h.openService).toHaveBeenCalledWith("svc-1");
  });
});

describe("ServiceCard picture (SVC-544)", () => {
  // FAILURE CAUGHT: the first-letter square ("C") coming back on the category
  // page for a service with no media and no icon.
  it("with no cover: the branded placeholder, not a letter", () => {
    h.rows = [];
    const { container } = render(<ServiceCard service={SERVICE} />);
    const box = container.querySelector<HTMLElement>("[data-media-thumb]")!;
    expect(box).toHaveClass("bg-accent", "h-full", "w-full");
    expect(box.querySelector("svg")).toHaveClass("text-primary");
    expect(box.textContent).toBe("");
    expect(screen.getAllByText(/^C/)).toHaveLength(1);
  });

  // FAILURE CAUGHT: the list card ignoring the resolved cover, so an uploaded
  // photo shows on Home but not on the category page.
  it("shows the cover in an 80 px rounded-lg box", () => {
    h.rows = [];
    const { container } = render(
      <ServiceCard
        service={{ ...SERVICE, cover: { src: "https://cdn.test/sp.webp", alt: null, art: false } }}
      />,
    );
    const img = container.querySelector("[data-media-thumb] img")!;
    expect(img).toHaveAttribute("src", "https://cdn.test/sp.webp");
    expect(img).toHaveAttribute("alt", "");
    const frame = container.querySelector('[data-card-column="right"]')!.firstElementChild!;
    expect(frame).toHaveClass("h-20", "w-20", "rounded-lg", "-mb-3");
    // min-h-3: with no ADD (unbookable), the -mb-3 overhang is given back,
    // so the picture can't hang over the status row under the main row.
    expect(container.querySelector('[data-card-column="right"]')!.lastElementChild).toHaveClass(
      "relative",
      "z-10",
      "min-h-3",
    );
    // F1 (device crop 08): ADD's own fill is bg-primary/5, 5 % alpha, so the
    // 12 px it overlaps the picture showed the picture through. The wrapper
    // carries an opaque bg-card base, with ADD's own rounded-lg corners.
    expect(container.querySelector('[data-card-column="right"]')!.lastElementChild).toHaveClass(
      "bg-card",
      "rounded-lg",
    );
  });

  // FAILURE CAUGHT (spec Do 4, Vipul's look): the category subtitle staying
  // on the list card after the redesign dropped it; the name back at text-sm.
  it("title-step name, duration kept, no category subtitle", () => {
    h.rows = [];
    render(<ServiceCard service={SERVICE} />);
    expect(screen.getByRole("heading", { name: "Ceiling fan installation" })).toHaveClass(
      "text-base",
      "font-semibold",
      "line-clamp-2",
    );
    expect(screen.getByText("60 mins")).toBeInTheDocument();
    expect(screen.queryByText("Electrician")).toBeNull();
  });
});
