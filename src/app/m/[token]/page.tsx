import type { Metadata } from "next";
import { CustomerMenu } from "./customer-menu";

export const metadata: Metadata = {
  title: "Cardápio",
  // Página por mesa, acessada via QR Code — não deve ser indexada.
  robots: { index: false, follow: false },
};

export default async function TableMenuPage({ params }: PageProps<"/m/[token]">) {
  const { token } = await params;
  return <CustomerMenu token={token} />;
}
