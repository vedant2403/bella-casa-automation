import { NextResponse } from "next/server";
import QRCode from "qrcode";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const targetUrl = searchParams.get("url");
  const tableId = searchParams.get("tableId") || "1";
  const format = searchParams.get("format") || "dataurl";

  const reqOrigin = new URL(request.url).origin;
  const resolvedUrl = targetUrl || `${reqOrigin}/table/${encodeURIComponent(tableId)}`;

  if (format === "svg") {
    const svg = await QRCode.toString(resolvedUrl, {
      type: "svg",
      margin: 2,
      color: {
        dark: "#ffffff",
        light: "#0b0b12",
      },
    });
    return new NextResponse(svg, {
      headers: { "Content-Type": "image/svg+xml" },
    });
  }

  const dataUrl = await QRCode.toDataURL(resolvedUrl, {
    width: 420,
    margin: 2,
    color: {
      dark: "#f8fafc",
      light: "#0b0b12",
    },
  });

  return NextResponse.json({ url: resolvedUrl, dataUrl });
}
