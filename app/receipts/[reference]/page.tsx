import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { getReceipt } from "@/lib/checkout";
import ReceiptDocument from "@/components/ReceiptDocument";
import ReceiptActions from "@/components/ReceiptActions";
export const metadata = {
  title: "Your receipt | Folio Dune",
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};
export default async function ReceiptPage({ params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  const receipt = await getReceipt(reference);
  if (!receipt) notFound();
  const qr = await QRCode.toDataURL(receipt.reference, {
    width: 300,
    margin: 4,
    errorCorrectionLevel: "M",
  });
  return (
    <main className="receipt-shell">
      <ReceiptDocument receipt={receipt} qr={qr} />
      <ReceiptActions shared={process.env.KIOSK_SHARED_DEVICE === "1"} />
    </main>
  );
}
