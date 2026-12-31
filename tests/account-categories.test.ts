import { describe, expect, it } from "vitest";
import {
  accountCategoryLabel,
  addAccountHref,
  defaultWrapperForCategory,
  groupAccountsBySection,
  wrapperAfterCategoryChange,
} from "@/lib/accounts/categories";
import { isInvestmentCategory, netDepositForAccount } from "@/lib/accounts/investment";
import { accountCategoryEnum } from "@/db/schema/accounts";

describe("account categories", () => {
  it("includes Cash, Lifetime ISA, and Stocks & Shares ISA as distinct types", () => {
    expect(accountCategoryEnum).toContain("CASH");
    expect(accountCategoryEnum).toContain("LIFETIME_ISA");
    expect(accountCategoryEnum).toContain("STOCKS_SHARES_ISA");
    expect(accountCategoryEnum).toContain("ISA");
    expect(accountCategoryLabel("LIFETIME_ISA")).toBe("Lifetime ISA");
    expect(accountCategoryLabel("STOCKS_SHARES_ISA")).toBe("Stocks & Shares ISA");
    expect(accountCategoryLabel("ISA")).toBe("ISA");
  });

  it("treats both ISA wrappers as investment accounts that accept net deposits", () => {
    expect(isInvestmentCategory("ISA")).toBe(true);
    expect(isInvestmentCategory("LIFETIME_ISA")).toBe(true);
    expect(isInvestmentCategory("STOCKS_SHARES_ISA")).toBe(true);
    expect(isInvestmentCategory("CASH")).toBe(false);
    expect(netDepositForAccount("LIFETIME_ISA", 250)).toBe(250);
    expect(netDepositForAccount("STOCKS_SHARES_ISA", 100)).toBe(100);
    expect(netDepositForAccount("CASH", 50)).toBeNull();
  });

  it("always shows Cash, Lifetime ISA, and Stocks & Shares ISA sections", () => {
    const grouped = groupAccountsBySection([
      { accountType: "ASSET", category: "CASH", name: "Chase" },
      { accountType: "ASSET", category: "ISA", name: "Hargreaves" },
      { accountType: "ASSET", category: "CRYPTO", name: "Crypto" },
      { accountType: "LIABILITY", category: "STUDENT_LOAN", name: "Loan" },
    ]);

    expect(grouped.assets.map((section) => section.title)).toEqual([
      "Cash",
      "Lifetime ISA",
      "Stocks & Shares ISA",
      "ISA",
      "Crypto",
    ]);
    expect(grouped.assets.find((section) => section.key === "CASH")?.accounts).toHaveLength(1);
    expect(grouped.assets.find((section) => section.key === "LIFETIME_ISA")?.accounts).toHaveLength(0);
    expect(grouped.assets.find((section) => section.key === "STOCKS_SHARES_ISA")?.accounts).toHaveLength(0);
    expect(grouped.assets.find((section) => section.key === "ISA")?.accounts[0]?.name).toBe("Hargreaves");
    expect(grouped.liabilities).toHaveLength(1);
  });

  it("builds add-account links for empty check-in sections", () => {
    expect(addAccountHref("LIFETIME_ISA")).toBe(
      "/settings?tab=accounts&add=1&category=LIFETIME_ISA"
    );
  });

  it("keeps Plan wrappers in sync when switching ISA types", () => {
    expect(defaultWrapperForCategory("STOCKS_SHARES_ISA")).toBe("STOCKS_ISA");
    expect(defaultWrapperForCategory("LIFETIME_ISA")).toBe("NONE");
    expect(wrapperAfterCategoryChange("STOCKS_SHARES_ISA", "NONE")).toBe("STOCKS_ISA");
    expect(wrapperAfterCategoryChange("LIFETIME_ISA", "STOCKS_ISA")).toBe("NONE");
  });
});
