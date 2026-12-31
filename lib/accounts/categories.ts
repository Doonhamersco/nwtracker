import type { AccountCategory, AccountWrapper } from "@/db/schema/accounts";

export const ACCOUNT_CATEGORY_LABELS: Record<AccountCategory, string> = {
  CASH: "Cash",
  ISA: "ISA",
  LIFETIME_ISA: "Lifetime ISA",
  STOCKS_SHARES_ISA: "Stocks & Shares ISA",
  CRYPTO: "Crypto",
  VEHICLE: "Vehicle",
  STUDENT_LOAN: "Student Loan",
  PENSION: "Pension",
  PROPERTY: "Property",
  STOCKS: "Stocks",
  OTHER_ASSET: "Other Asset",
  OTHER_LIABILITY: "Other Liability",
};

/** Categories offered when creating a new account. Legacy ISA stays available when editing. */
export const CREATE_ACCOUNT_CATEGORIES: Array<{
  value: AccountCategory;
  label: string;
}> = [
  { value: "CASH", label: "Cash" },
  { value: "LIFETIME_ISA", label: "Lifetime ISA" },
  { value: "STOCKS_SHARES_ISA", label: "Stocks & Shares ISA" },
  { value: "CRYPTO", label: "Crypto" },
  { value: "VEHICLE", label: "Vehicle" },
  { value: "STUDENT_LOAN", label: "Student Loan" },
  { value: "PENSION", label: "Pension" },
  { value: "PROPERTY", label: "Property" },
  { value: "STOCKS", label: "Stocks" },
  { value: "OTHER_ASSET", label: "Other Asset" },
  { value: "OTHER_LIABILITY", label: "Other Liability" },
];

export const EDIT_ACCOUNT_CATEGORIES: Array<{
  value: AccountCategory;
  label: string;
}> = [
  { value: "CASH", label: "Cash" },
  { value: "LIFETIME_ISA", label: "Lifetime ISA" },
  { value: "STOCKS_SHARES_ISA", label: "Stocks & Shares ISA" },
  { value: "ISA", label: "ISA (legacy)" },
  { value: "CRYPTO", label: "Crypto" },
  { value: "VEHICLE", label: "Vehicle" },
  { value: "STUDENT_LOAN", label: "Student Loan" },
  { value: "PENSION", label: "Pension" },
  { value: "PROPERTY", label: "Property" },
  { value: "STOCKS", label: "Stocks" },
  { value: "OTHER_ASSET", label: "Other Asset" },
  { value: "OTHER_LIABILITY", label: "Other Liability" },
];

export const ALWAYS_SHOWN_ASSET_SECTIONS = [
  "CASH",
  "LIFETIME_ISA",
  "STOCKS_SHARES_ISA",
] as const;

export type AlwaysShownAssetSection = (typeof ALWAYS_SHOWN_ASSET_SECTIONS)[number];

const ASSET_SECTION_ORDER: AccountCategory[] = [
  "CASH",
  "LIFETIME_ISA",
  "STOCKS_SHARES_ISA",
  "ISA",
  "CRYPTO",
  "PENSION",
  "STOCKS",
  "PROPERTY",
  "VEHICLE",
  "OTHER_ASSET",
];

export interface AccountSection<T> {
  key: string;
  title: string;
  category: string | null;
  accounts: T[];
  alwaysShow: boolean;
  addCategory: AccountCategory | null;
}

export function accountCategoryLabel(category: string): string {
  return ACCOUNT_CATEGORY_LABELS[category as AccountCategory] ?? category;
}

export function isAccountCategory(value: string): value is AccountCategory {
  return value in ACCOUNT_CATEGORY_LABELS;
}

export function addAccountHref(category?: string): string {
  const params = new URLSearchParams({ tab: "accounts", add: "1" });
  if (category) params.set("category", category);
  return `/settings?${params.toString()}`;
}

export function defaultWrapperForCategory(
  category: string,
  wrapper?: string | null
): AccountWrapper {
  if (wrapper && wrapper !== "NONE") return wrapper as AccountWrapper;
  if (category === "STOCKS_SHARES_ISA" || category === "ISA") return "STOCKS_ISA";
  return "NONE";
}

export function wrapperAfterCategoryChange(
  nextCategory: string,
  currentWrapper: string | null | undefined
): AccountWrapper {
  const wrapper = (currentWrapper ?? "NONE") as AccountWrapper;
  if (nextCategory === "STOCKS_SHARES_ISA") return "STOCKS_ISA";
  if (nextCategory === "LIFETIME_ISA" && wrapper === "STOCKS_ISA") return "NONE";
  if (nextCategory === "CASH" && wrapper === "STOCKS_ISA") return "NONE";
  return wrapper;
}

export function isIsaLikeCategory(category: string): boolean {
  return (
    category === "ISA" ||
    category === "LIFETIME_ISA" ||
    category === "STOCKS_SHARES_ISA"
  );
}

export function groupAccountsBySection<
  T extends { type?: string; accountType?: string; category: string },
>(accounts: T[]): {
  assets: AccountSection<T>[];
  liabilities: T[];
} {
  const assetAccounts = accounts.filter(
    (account) => (account.accountType ?? account.type) === "ASSET"
  );
  const liabilities = accounts.filter(
    (account) => (account.accountType ?? account.type) === "LIABILITY"
  );

  const byCategory = new Map<string, T[]>();
  for (const account of assetAccounts) {
    const list = byCategory.get(account.category) ?? [];
    list.push(account);
    byCategory.set(account.category, list);
  }

  const seen = new Set<string>();
  const assets: AccountSection<T>[] = [];

  for (const category of ASSET_SECTION_ORDER) {
    seen.add(category);
    const sectionAccounts = byCategory.get(category) ?? [];
    const alwaysShow = (ALWAYS_SHOWN_ASSET_SECTIONS as readonly string[]).includes(
      category
    );
    if (!alwaysShow && sectionAccounts.length === 0) continue;
    assets.push({
      key: category,
      title: accountCategoryLabel(category),
      category,
      accounts: sectionAccounts,
      alwaysShow,
      addCategory: alwaysShow ? category : null,
    });
  }

  for (const [category, sectionAccounts] of byCategory) {
    if (seen.has(category) || sectionAccounts.length === 0) continue;
    assets.push({
      key: category,
      title: accountCategoryLabel(category),
      category,
      accounts: sectionAccounts,
      alwaysShow: false,
      addCategory: null,
    });
  }

  return { assets, liabilities };
}
