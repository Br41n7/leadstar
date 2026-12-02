import { PageHeading } from "@/components/dashboard/page-heading";
import { getAuthContext } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function MeetingsPage() {
  const { supabase, orgId } = await getAuthContext();
  const { data: meetings, error } = await supabase
    .from("meetings")
    .select("id, title, starts_at, status, timezone")
    .eq("org_id", orgId)
    .order("starts_at", { ascending: true });

  if (error) throw new Error(error.message);

  return (
    <>
      <PageHeading title="Meetings" description="Booked calls confirmed by your calendar provider." />
      {meetings?.length ? (
        <div className="space-y-3">
          {meetings.map((meeting) => (
            <div key={meeting.id} className="flex items-center justify-between rounded-xl border border-border bg-card p-4">
              <div>
                <p className="font-medium">{meeting.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {new Date(meeting.starts_at).toLocaleString()} · {meeting.timezone}
                </p>
              </div>
              <span className="text-sm text-muted-foreground">{meeting.status}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center">
          <p className="font-medium">No meetings booked yet</p>
          <p className="mt-2 text-sm text-muted-foreground">Google Calendar booking arrives in Phase 5.</p>
        </div>
      )}
    </>
  );
}
