import { PageHeading } from "@/components/dashboard/page-heading";
import { getAuthContext } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function BillingPage() {
  const { supabase, orgId } = await getAuthContext();
  const [{ data: wallet }, { data: transactions }] = await Promise.all([
    supabase
      .from("wallets")
      .select("balance_credits, currency, updated_at")
      .eq("org_id", orgId)
      .maybeSingle(),
    supabase
      .from("credit_transactions")
      .select("id, amount_credits, reason, reference, created_at")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  return (
    <>
      <PageHeading
        title="Billing & Credits"
        description="Credit purchases and usage are recorded in an immutable ledger."
      />
      <div className="rounded-xl border border-border bg-card p-6">
        <p className="text-sm text-muted-foreground">Available credits</p>
        <p className="mt-2 text-4xl font-semibold">{wallet?.balance_credits ?? 0}</p>
        <p className="mt-2 text-xs text-muted-foreground">
          Currency: {wallet?.currency || "USD"} · Paystack checkout arrives in Phase 5.
        </p>
      </div>
      <section className="mt-8">
        <h2 className="mb-4 font-semibold">Transaction history</h2>
        {transactions?.length ? (
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <table className="w-full text-sm">
              <thead className="border-b border-border text-left text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Reference</th>
                  <th className="px-4 py-3 font-medium">Reason</th>
                  <th className="px-4 py-3 font-medium">Credits</th>
                  <th className="px-4 py-3 font-medium">Date</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((tx) => (
                  <tr key={tx.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3 font-mono text-xs">{tx.reference}</td>
                    <td className="px-4 py-3">{tx.reason}</td>
                    <td className="px-4 py-3">{tx.amount_credits > 0 ? "+" : ""}{tx.amount_credits}</td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {new Date(tx.created_at).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
            No credit transactions recorded yet.
          </div>
        )}
      </section>
    </>
  );
}
