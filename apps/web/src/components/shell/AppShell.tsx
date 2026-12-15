"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import { SWRConfig } from "swr";
import { fetcher } from "@/lib/api";
import { useLive } from "@/lib/useLive";
import { TicketDrawerHost } from "../tickets/TicketDrawer";
import { AlertDrawerHost } from "../alerts/AlertDrawer";
import { AlertWatcher } from "../alerts/AlertWatcher";
import { CommandPalette } from "./CommandPalette";
import { Copilot } from "./Copilot";
import { Footer } from "./Footer";
import { Header } from "./Header";

function Live() {
  useLive();
  return null;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [cmdk, setCmdk] = useState(false);
  const close = useCallback(() => setCmdk(false), []);
  const [ask, setAsk] = useState(false);
  const closeAsk = useCallback(() => setAsk(false), []);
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
          <Header onSearch={() => setCmdk(true)} onAsk={() => setAsk(true)} />
        </Suspense>
        <main>
          <Suspense>{children}</Suspense>
        </main>
        <Footer />
      </div>
      <CommandPalette open={cmdk} onClose={close} />
      <Copilot open={ask} onClose={closeAsk} />
      <Suspense>
        <TicketDrawerHost />
        <AlertDrawerHost />
        <AlertWatcher />
      </Suspense>
    </SWRConfig>
  );
}
