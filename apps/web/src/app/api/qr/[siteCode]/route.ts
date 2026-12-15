import QRCode from "qrcode";

export const dynamic = "force-dynamic";

/** PNG QR code that opens the public report form for one site. */
export async function GET(req: Request, { params }: { params: Promise<{ siteCode: string }> }) {
  const { siteCode } = await params;
  const code = siteCode.toUpperCase().replace(/[^A-Z0-9-]/g, "");
  const origin = process.env.PUBLIC_WEB_URL ?? new URL(req.url).origin;
  const png = await QRCode.toBuffer(`${origin}/r/${code}`, { width: 512, margin: 2, color: { dark: "#1D231F", light: "#FFFFFF" } });
  return new Response(new Uint8Array(png), {
    headers: { "content-type": "image/png", "content-disposition": `inline; filename="qr-${code}.png"`, "cache-control": "public, max-age=3600" },
  });
}
