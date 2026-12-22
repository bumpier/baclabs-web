import { brand } from "@/config/brand";
import { TrustBox } from "@/components/funnel/TrustBox";
import { TrustpilotLogoLink } from "@/components/funnel/TrustpilotLogoLink";

/**
 * Trustpilot's own widget as a home page section. The home page renders it
 * only once brand.trustpilot.showRating is on, when it shows the score; until
 * then the request for a review is the line under the review cards
 * (TrustpilotReviewCards), so a new profile's 0.0 TrustScore is never put in
 * front of shoppers and the request does not take a section of its own.
 *
 * The Review Collector branch is kept for any page that wants the button
 * before the score is shown. Its copy asks neutrally and offers nothing:
 * Trustpilot removes incentivised reviews, and an incentivised review that
 * does not say so is a fake review under the DMCC Act 2024.
 */
export function TrustpilotReviews() {
  const { businessUnitId, showRating } = brand.trustpilot;
  if (!businessUnitId) return null;

  return (
    <section className="section" aria-labelledby="trustpilot-heading">
      <h2 id="trustpilot-heading" className="text-2xl">
        {showRating ? "Reviewed on Trustpilot" : "Bought from us?"}
      </h2>
      <p className="measure mt-2 text-base text-ink-soft">
        {showRating
          ? "Every review is published by Trustpilot, not by us."
          : "Tell other buyers how it went, good or bad. Reviews are posted on Trustpilot, not edited by us."}
      </p>
      <TrustpilotLogoLink className="mt-5" />
      <div className="mt-4 max-w-md">
        {showRating ? (
          <TrustBox template="mini" height="150px" />
        ) : (
          <TrustBox template="reviewCollector" height="52px" />
        )}
      </div>
    </section>
  );
}
