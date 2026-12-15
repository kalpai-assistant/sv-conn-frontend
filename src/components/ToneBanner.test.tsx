import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { AlertTriangle } from "lucide-react";
import { ToneBanner, type Tone } from "./ToneBanner";

const TONES: Tone[] = ["success", "warning", "destructive", "primary"];

describe("ToneBanner (SVC-523)", () => {
  // FAILURE CAUGHT: a tone wired to another tone's token (a destructive
  // banner painted warning, a success banner left amber), or the surface
  // drifting from the soft spec `bg-<tone>/10 border-<tone>/30`.
  it.each(TONES)("%s: the surface and the icon take the %s token", (tone) => {
    render(<ToneBanner tone={tone} icon={AlertTriangle} title="Title" detail="Detail" />);
    const root = screen.getByTestId("tone-banner");
    expect(root).toHaveClass(`bg-${tone}/10`, `border-${tone}/30`, "rounded-xl", "p-4");
    const icon = root.querySelector("svg")!;
    expect(icon).toHaveClass(`text-${tone}`, "h-5", "w-5");
  });

  // FAILURE CAUGHT: the words going back to the tone colour. `text-success`
  // on its own tint over the page background is 4.39:1, below AA; foreground
  // and muted-foreground pass on every tint (styles.contrast.test.ts).
  it.each(TONES)("%s: title is foreground, detail is muted-foreground", (tone) => {
    render(<ToneBanner tone={tone} icon={AlertTriangle} title="Title" detail="Detail" />);
    expect(screen.getByText("Title")).toHaveClass("text-sm", "font-semibold", "text-foreground");
    expect(screen.getByText("Detail")).toHaveClass("text-sm", "text-muted-foreground");
    expect(screen.getByText("Title").className).not.toMatch(new RegExp(`text-${tone}\\b`));
  });

  // FAILURE CAUGHT: a tappable banner (push off, account health) rendering
  // as a div, so the tap does nothing and TalkBack doesn't call it a button.
  it("is one button when it has onClick, and passes aria-expanded through", () => {
    const onClick = vi.fn();
    render(
      <ToneBanner
        tone="success"
        icon={AlertTriangle}
        title="Account health"
        onClick={onClick}
        aria-expanded={false}
        trailing={<span>chev</span>}
      />,
    );
    const button = screen.getByRole("button", { name: /account health/i });
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).toHaveAttribute("type", "button");
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  // FAILURE CAUGHT: the right-hand action or the content under the text
  // (AssignedPro's "Assign someone") being dropped by the shared layout.
  it("renders the trailing action and children, and no detail line when none is given", () => {
    render(
      <ToneBanner
        tone="warning"
        icon={AlertTriangle}
        title="Only a title"
        trailing={<button type="button">Turn on</button>}
      >
        <p>below</p>
      </ToneBanner>,
    );
    expect(screen.getByRole("button", { name: "Turn on" })).toBeInTheDocument();
    expect(screen.getByText("below")).toBeInTheDocument();
    const muted = screen.getByTestId("tone-banner").querySelectorAll(".text-muted-foreground");
    expect(muted).toHaveLength(0);
  });
});
