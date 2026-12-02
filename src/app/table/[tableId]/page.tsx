import GuestExperience from "@/components/GuestExperience";

export default async function TablePage({
  params,
  searchParams,
}: {
  params: Promise<{ tableId: string }>;
  searchParams: Promise<{ ref?: string }>;
}) {
  const { tableId } = await params;
  const { ref } = await searchParams;

  return <GuestExperience tableId={tableId} initialRef={ref} />;
}
