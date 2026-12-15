"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import { SWRConfig } from "swr";
import { fetcher } from "@/lib/api";
import { useLive } from "@/lib/useLive";
import { TicketDrawerHost } from "../tickets/TicketDrawer";
import { CommandPalette } from "./CommandPalette";
import { Footer } from "./Footer";
import { Header } from "./Header";

function Live() {
  useLive();
  return null;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [cmdk, setCmdk] = useState(false);
  const close = useCallback(() => setCmdk(false), []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdk((o) => !o);
      }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  return (
    <SWRConfig value={{ fetcher, revalidateOnFocus: true, dedupingInterval: 1500 }}>
      <Live />
      <div className="app">
        <Suspense>
          <Header onSearch={() => setCmdk(true)} />
        </Suspense>
        <main>
          <Suspense>{children}</Suspense>
        </main>
        <Footer />
      </div>
      <CommandPalette open={cmdk} onClose={close} />
      <Suspense>
        <TicketDrawerHost />
      </Suspense>
    </SWRConfig>
  );
}
