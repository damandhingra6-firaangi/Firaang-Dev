"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { trackGoogleAdsConversion } from "@/lib/analytics-vendors";
import {
  GOOGLE_ADS_CONVERSION_HANDOFF_KEY,
  parseGoogleAdsConversionHandoff,
} from "@/lib/google-ads-conversion-handoff";

export default function GoogleAdsConversionRedirect() {
  const hasStarted = useRef(false);

  useEffect(() => {
    if (hasStarted.current) {
      return;
    }
    hasStarted.current = true;

    if (window.location.search || window.location.hash) {
      window.history.replaceState(window.history.state, "", "/google-ads-conversion");
    }

    let rawHandoff: string | null;
    try {
      rawHandoff = window.sessionStorage.getItem(GOOGLE_ADS_CONVERSION_HANDOFF_KEY);
      window.sessionStorage.removeItem(GOOGLE_ADS_CONVERSION_HANDOFF_KEY);
    } catch {
      return;
    }

    const handoff = parseGoogleAdsConversionHandoff(rawHandoff, window.location.origin);
    if (!handoff) {
      return;
    }

    trackGoogleAdsConversion({
      transactionId: handoff.transactionId,
      currencyCode: handoff.currencyCode,
      value: handoff.value,
    });

    window.setTimeout(() => {
      window.location.replace(handoff.redirectTarget);
    }, 1_000);
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F8F5F0] px-6 text-center text-[#302925]">
      <div className="max-w-lg">
        <h1 className="text-xl font-semibold">Google Ads conversion</h1>
        <p className="mt-3 text-sm leading-6 text-[#756A63]">
          This page records a purchase conversion only after a verified checkout.
          If opened directly, no purchase conversion is sent. Site-wide Google tags
          can still be checked here with Tag Assistant.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex rounded-full bg-[#B54847] px-5 py-3 text-sm font-semibold text-white"
        >
          Return to Firaang
        </Link>
      </div>
    </main>
  );
}
