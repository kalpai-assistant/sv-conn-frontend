import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { pushBackInterceptor } from "@/lib/back-interceptor";
import { STAR_STYLE } from "@/lib/star-fill";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";

interface ReviewSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (rating: number, comment: string) => void;
  onSkip: () => void;
  isSubmitting?: boolean;
}

const MAX_COMMENT_LENGTH = 500;

export function ReviewSheet({
  open,
  onOpenChange,
  onSubmit,
  onSkip,
  isSubmitting = false,
}: ReviewSheetProps) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");

  // SVC-550: Android back dismisses the sheet, exactly as the X or an overlay
  // tap does (the tracking page counts that as skipped), instead of leaving
  // the page. It never submits, and it is not held while submitting, because
  // the X is not either. Registered only while open, with a ref for the
  // latest onOpenChange (SearchSheet's pattern, SVC-508).
  const onOpenChangeRef = useRef(onOpenChange);
  useEffect(() => {
    onOpenChangeRef.current = onOpenChange;
  }, [onOpenChange]);
  useEffect(() => {
    if (!open) return;
    return pushBackInterceptor(() => {
      onOpenChangeRef.current(false);
      return true;
    });
  }, [open]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="rounded-t-2xl">
        <SheetHeader>
          <SheetTitle>Rate your service</SheetTitle>
          <SheetDescription>How was your experience with the provider?</SheetDescription>
        </SheetHeader>

        <div className="mt-4 flex flex-col gap-4">
          {/* Star rating */}
          <div className="flex items-center justify-center gap-2">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                disabled={isSubmitting}
                onClick={() => setRating(star)}
                aria-label={`Rate ${star} star${star > 1 ? "s" : ""}`}
              >
                <svg
                  className={`h-9 w-9 transition-colors ${rating >= star ? "" : "text-border"}`}
                  style={rating >= star ? STAR_STYLE : undefined}
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                </svg>
              </button>
            ))}
          </div>

          {/* Optional comment */}
          <div>
            <textarea
              className="w-full rounded-lg border border-border bg-background p-3 text-sm"
              placeholder="Leave a comment (optional)"
              maxLength={MAX_COMMENT_LENGTH}
              rows={3}
              disabled={isSubmitting}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
            <p className="mt-1 text-right text-xs text-muted-foreground">
              {comment.length}/{MAX_COMMENT_LENGTH}
            </p>
            {/* SVC-388: a comment can surface as a snippet on the service card. */}
            <p className="mt-1 text-xs text-muted-foreground">
              Your first name and comment may be shown to other customers.
            </p>
          </div>

          {/* Submit */}
          <button
            type="button"
            onClick={() => onSubmit(rating, comment)}
            disabled={rating === 0 || isSubmitting}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-primary-foreground disabled:opacity-50"
          >
            {isSubmitting ? <Loader2 className="h-5 w-5 animate-spin" /> : null}
            Submit Review
          </button>

          {/* Skip */}
          <button
            type="button"
            onClick={onSkip}
            disabled={isSubmitting}
            className="text-center text-sm font-medium text-muted-foreground disabled:opacity-50"
          >
            Skip
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
