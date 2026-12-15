import { AssetPage } from "@/components/assets/AssetPage";

export default async function Page({ params }: { params: Promise<{ tag: string }> }) {
  const { tag } = await params;
  return <AssetPage tag={decodeURIComponent(tag)} />;
}
