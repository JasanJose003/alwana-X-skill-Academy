"use client";
import { createContext, useCallback, useContext, useState } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface Opts { title: string; description?: string; confirmText?: string; destructive?: boolean }
const Ctx = createContext<(o: Opts) => Promise<boolean>>(async () => false);

/** const confirm = useConfirm(); if (await confirm({ title: "Delete?" })) ... */
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<(Opts & { resolve: (v: boolean) => void }) | null>(null);
  const confirm = useCallback((o: Opts) => new Promise<boolean>((resolve) => setState({ ...o, resolve })), []);
  const close = (v: boolean) => { state?.resolve(v); setState(null); };
  return (
    <Ctx.Provider value={confirm}>
      {children}
      <Dialog open={!!state} onOpenChange={(o) => !o && close(false)}>
        {state && (
          <DialogContent title={state.title} description={state.description}>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => close(false)}>Cancel</Button>
              <Button variant={state.destructive ? "destructive" : "default"} onClick={() => close(true)}>{state.confirmText ?? "Confirm"}</Button>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </Ctx.Provider>
  );
}
export const useConfirm = () => useContext(Ctx);
