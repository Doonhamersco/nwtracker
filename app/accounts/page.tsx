import { redirect } from "next/navigation";

export default async function AccountsRedirectPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; add?: string }>;
}) {
  const query = await searchParams;
  const params = new URLSearchParams({ tab: "accounts" });
  if (query.add === "1" || query.category) params.set("add", "1");
  if (query.category) params.set("category", query.category);
  redirect(`/settings?${params.toString()}`);
}
