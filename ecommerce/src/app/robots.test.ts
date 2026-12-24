import { describe, expect, it } from "vitest";
import robots from "./robots";

describe("robots directives", () => {
  it("allows crawlers to follow the exchange-return redirect", () => {
    const metadata = robots();
    const rules = Array.isArray(metadata.rules) ? metadata.rules : [metadata.rules];

    expect(rules.some((rule) =>
      Array.isArray(rule.disallow) && rule.disallow.some((path) => path.startsWith("/exchange-return")),
    )).toBe(false);
  });
});
