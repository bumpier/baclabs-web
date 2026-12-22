import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { contentHref } from "@/lib/blog-migration";
import { SignupPopup } from "@/components/mailing-list/SignupPopup";

/**
 * Layout for the alternate home page (/home-b), a design proposal that sits
 * beside the live home page without replacing it.
 *
 * The same header, footer and signup pop-up as the store layout
 * (app/(baclab)/(store)/layout.tsx), minus the tall promo band: on a phone
 * that band takes the first third of the screen, and the proposal folds its
 * three lines (price claim, next-day deadline, free delivery) into the page's
 * own first screen instead. The header's Buy button stays on this page.
 */
export const revalidate = 300;

export default function AltLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <Header guidesHref={contentHref("/guides")} buyHref="#buy" />
      <main id="main" className="flex-1">
        {children}
      </main>
      <Footer />
      <SignupPopup />
    </div>
  );
}
