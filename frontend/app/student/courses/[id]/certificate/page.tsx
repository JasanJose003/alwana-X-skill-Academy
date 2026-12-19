"use client";
import { use } from "react";
import Link from "next/link";
import { ArrowLeft, Award, Printer } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { useAuth } from "@/context/AuthContext";
import { LogoMark } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorBox, Skeleton } from "@/components/ui/misc";
import { APP_NAME } from "@/lib/brand";

interface Cert { code: string; studentName: string; courseTitle: string; lessonCount: number; issuedAt: string }

export default function CertificatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { settings } = useAuth();
  const { data, error, reload } = useApi<Cert>(`/student/courses/${id}/certificate`);
  const back = <Link href={`/student/courses/${id}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Back to course</Link>;
  if (error?.code === "COURSE_INCOMPLETE") return <div className="space-y-4">{back}<EmptyState icon={Award} title="Your certificate is waiting" description={error.message} /></div>;
  if (error) return <div className="space-y-4">{back}<ErrorBox message={error.message} onRetry={reload} /></div>;
  if (!data) return <Skeleton className="aspect-[1.414] max-w-4xl" />;
  return (
    <>
      <div className="mb-5 flex max-w-4xl items-center justify-between gap-3">{back}<Button onClick={() => window.print()}><Printer /> Print or save as PDF</Button></div>
      {/* Fixed colours: a certificate looks the same in light mode, dark mode and on paper */}
      <div className="certificate relative flex max-w-4xl flex-col overflow-hidden rounded-xl border bg-white text-[#0c262b] sm:aspect-[1.414]">
        <div className="flex h-4 shrink-0"><span className="flex-1 bg-[#f2b53a]" /><span className="flex-1 bg-[#e8573a]" /><span className="flex-1 bg-[#2fa59a]" /><span className="flex-1 bg-[#4d74e0]" /></div>
        <div className="flex flex-1 flex-col justify-between gap-10 p-8 sm:p-14">
          <div className="flex items-center gap-3"><LogoMark className="h-12 w-12" /><span className="font-display text-xl font-bold">{settings?.platformName || APP_NAME}</span></div>
          <div>
            <p className="text-lg">This certifies that</p>
            <p className="mt-2 break-words font-display text-4xl font-bold leading-tight sm:text-6xl">{data.studentName}</p>
            <p className="mt-6 text-lg">successfully completed</p>
            <p className="mt-1 break-words font-display text-2xl font-bold sm:text-3xl">{data.courseTitle}</p>
          </div>
          <div className="flex flex-wrap justify-between gap-4 border-t border-[#0c262b]/20 pt-4 text-sm">
            <span>{new Date(data.issuedAt).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}</span><span>Certificate no. {data.code}</span>
          </div>
        </div>
      </div>
    </>
  );
}
