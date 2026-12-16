import { redirect } from "next/navigation";

export default async function PurchasingFallbackPage({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}) {
  const { slug } = await params;
  redirect(slug[0] === "suppliers" ? "/app/suppliers" : "/app/purchases");
}
