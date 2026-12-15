import { PublicReport } from "@/components/public/PublicReport";

export default async function Page({ params }: { params: Promise<{ siteCode: string }> }) {
  const { siteCode } = await params;
  return <PublicReport siteCode={siteCode.toUpperCase()} />;
}
