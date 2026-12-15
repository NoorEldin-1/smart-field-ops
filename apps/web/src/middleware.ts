import createMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";
import { routing } from "./i18n/routing";

const intl = createMiddleware(routing);

/** `?lang=ar` switches language on any link (e.g. a printed QR code). */
export default function middleware(req: NextRequest) {
  const lang = req.nextUrl.searchParams.get("lang");
  if (lang && routing.locales.includes(lang as never)) {
    const url = req.nextUrl.clone();
    url.searchParams.delete("lang");
    url.pathname = url.pathname.replace(/^\/(en|ar)(?=\/|$)/, "") || "/";
    url.pathname = `/${lang}${url.pathname === "/" ? "" : url.pathname}`;
    const res = NextResponse.redirect(url);
    return res;
  }
  return intl(req);
}

export const config = { matcher: ["/((?!api|_next|uploads|.*\\..*).*)"] };
