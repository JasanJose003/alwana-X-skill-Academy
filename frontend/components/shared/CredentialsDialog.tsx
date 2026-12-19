"use client";
import { useState } from "react";
import { Check, Copy, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { Credentials } from "@/types";

export function CredentialsDialog({ creds, onClose, title = "Student credentials" }: { creds: Credentials | null; onClose: () => void; title?: string }) {
  const [copied, setCopied] = useState<string | null>(null);
  const loginUrl = typeof window !== "undefined" ? `${window.location.origin}/login` : "/login";
  const all = creds ? `Login: ${loginUrl}\nUsername: ${creds.username}\nEmail: ${creds.email}\nPassword: ${creds.password}` : "";
  const copy = async (k: string, v: string) => {
    try { await navigator.clipboard.writeText(v); setCopied(k); setTimeout(() => setCopied(null), 1500); }
    catch { toast.error("Couldn't access the clipboard. Select and copy the text manually."); }
  };
  return (
    <Dialog open={!!creds} onOpenChange={(o) => !o && onClose()}>
      {creds && (
        <DialogContent title={title} description="Copy these now. The password is not stored in readable form and won't be shown again.">
          <div className="space-y-2">
            {[["Username", creds.username], ["Email", creds.email], ["Password", creds.password]].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-3 rounded-xl border bg-background/50 px-3 py-2">
                <div className="min-w-0"><p className="text-xs text-muted-foreground">{k}</p><p className="truncate font-mono text-sm">{v}</p></div>
                <Button size="icon" variant="ghost" onClick={() => copy(k, v)} aria-label={`Copy ${k}`}>{copied === k ? <Check className="text-success" /> : <Copy />}</Button>
              </div>
            ))}
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => copy("all", all)}>{copied === "all" ? <Check /> : <KeyRound />} Copy all for sharing</Button>
            <Button onClick={onClose}>Done</Button>
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}
