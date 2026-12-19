"use client";
import { Megaphone } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { AnnouncementCard } from "@/components/shared/AnnouncementCard";
import { EmptyState, ErrorBox, PageHeader, Skeleton } from "@/components/ui/misc";
import type { Announcement } from "@/types";

export default function StudentAnnouncements() {
  const { data, error, reload } = useApi<Announcement[]>("/student/announcements");
  return (
    <>
      <PageHeader title="Announcements" description="News from your instructor" />
      {error ? <ErrorBox message={error.message} onRetry={reload} /> : !data ? <Skeleton className="h-64" />
        : !data.length ? <EmptyState icon={Megaphone} title="Nothing yet" description="When your instructor posts something, you'll see it here." />
        : <div className="max-w-3xl space-y-4">{data.map((a) => <AnnouncementCard key={a.id} a={a} />)}</div>}
    </>
  );
}
