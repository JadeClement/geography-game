"use client";

import { cn } from "@/lib/cn";
import { giveUpBtn, promptActionGroup, promptSubmitBtn } from "@/lib/ui";
import GiveUpButton from "@/components/GiveUpButton";

/**
 * Compact Submit + Give up pair that sits beside a country prompt or text box
 * so the host header/card stays one row tall.
 *
 * `reserveGiveUp` keeps the Give up slot in layout when the button is hidden,
 * so Find-it prompts don't jump when the control disappears between rounds.
 */
export default function PromptActions({
  showSubmit = false,
  onSubmit,
  submitLabel = "Submit",
  submitDisabled = false,
  submitType = "button",
  showGiveUp = false,
  onGiveUp,
  giveUpDisabled = false,
  reserveGiveUp = false,
  className,
}) {
  const keepGiveUpSlot = showGiveUp || reserveGiveUp;
  if (!showSubmit && !keepGiveUpSlot) return null;

  return (
    <div className={cn(promptActionGroup, className)}>
      {showSubmit ? (
        <button
          type={submitType}
          className={promptSubmitBtn}
          onClick={submitType === "submit" ? undefined : onSubmit}
          disabled={submitDisabled}
        >
          {submitLabel}
        </button>
      ) : null}
      {showGiveUp ? (
        <GiveUpButton onClick={onGiveUp} disabled={giveUpDisabled} />
      ) : keepGiveUpSlot ? (
        <span className={cn(giveUpBtn, "invisible")} aria-hidden="true">
          Give up
        </span>
      ) : null}
    </div>
  );
}
