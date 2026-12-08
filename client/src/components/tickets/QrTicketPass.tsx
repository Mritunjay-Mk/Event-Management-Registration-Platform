import { useEffect, useState } from "react";
import { Download, QrCode } from "lucide-react";
import QRCode from "qrcode";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

interface QrTicketPassProps {
  registrationId: string;
  eventSlug: string;
  ticketCategoryName: string;
}

export function QrTicketPass({
  registrationId,
  eventSlug,
  ticketCategoryName,
}: QrTicketPassProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");

  useEffect(() => {
    let active = true;
    const payload = JSON.stringify({
      registrationId,
      event: eventSlug,
      ticket: ticketCategoryName,
    });

    void QRCode.toDataURL(payload, {
      width: 192,
      margin: 1,
      color: {
        dark: "#0f172a",
        light: "#ffffff",
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl("");
      });

    return () => {
      active = false;
    };
  }, [registrationId, eventSlug, ticketCategoryName]);

  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border bg-white p-3 text-center shadow-xs">
      {qrDataUrl ? (
        <img
          src={qrDataUrl}
          alt={`QR Pass for ${registrationId}`}
          width={128}
          height={128}
          className="h-32 w-32 rounded-lg border border-slate-100"
        />
      ) : (
        <Skeleton className="h-32 w-32 rounded-lg" />
      )}
      <p className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600">
        <QrCode className="h-3 w-3 text-primary" />
        Scan for Check-In
      </p>
      {qrDataUrl && (
        <Button asChild variant="outline" size="sm" className="h-7 px-2.5 text-xs print:hidden">
          <a href={qrDataUrl} download={`${registrationId}-qr.png`}>
            <Download className="h-3 w-3" />
            Save QR
          </a>
        </Button>
      )}
    </div>
  );
}
