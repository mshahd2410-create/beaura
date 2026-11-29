"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { ArrowDownToLine, Clock, Search, Wallet } from "lucide-react";

type MuaWallet = {
  id: string;
  user_id: string;
  user_type: string;
  available_balance: number;
  pending_balance: number;
  frozen_balance: number;
  total_earned: number;
  total_withdrawn: number;
  created_at: string | null;
  updated_at: string | null;
};

type WalletTransaction = {
  id: string;
  wallet_id: string;
  user_id: string;
  user_type: string;
  booking_id: string | null;
  transaction_type: string;
  amount: number;
  status: string;
  description: string | null;
  created_at: string;
};

type WalletDebt = { id: string; booking_id: string; original_amount: number; remaining_amount: number; status: string; reason: string; created_at: string };

type DebtRepayment = { id:string; booking_id:string; amount:number; repayment_method:string; transfer_reference:string|null; created_at:string; };\ntype Filter = "all" | "earning" | "freeze" | "unfreeze";

export default function MuaWalletPage() {
  const [wallet, setWallet] = useState<MuaWallet | null>(null);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [repayments, setRepayments] = useState<DebtRepayment[]>([]);
  const [debts, setDebts] = useState<WalletDebt[]>([]);
  const [loading, setLoading] = useState(true);
  const [requesting, setRequesting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const [payoutOpen, setPayoutOpen] = useState(false);
  const [payoutAmount, setPayoutAmount] = useState("");
  const [payoutMethod, setPayoutMethod] = useState("");
  const [payoutDetails, setPayoutDetails] = useState("");

  useEffect(() => {
    loadWallet();
  }, []);

  async function loadWallet() {
    setLoading(true);
    setLoadError(null);

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setLoadError("You must be logged in.");
      setLoading(false);
      return;
    }

    let { data: walletData, error: walletError } = await supabase
      .from("wallets")
      .select("*")
      .eq("user_id", user.id)
      .eq("user_type", "mua")
      .maybeSingle();

    if (walletError) {
      setLoadError(walletError.message);
      setLoading(false);
      return;
    }

    if (!walletData) {
      const { data: createdWallet, error: createError } = await supabase
        .from("wallets")
        .insert({
          user_id: user.id,
          user_type: "mua",
          available_balance: 0,
          pending_balance: 0,
          frozen_balance: 0,
          total_earned: 0,
          total_withdrawn: 0,
        })
        .select()
        .single();

      if (createError) {
        setLoadError(createError.message);
        setLoading(false);
        return;
      }

      walletData = createdWallet;
    }

    const transactionsRes = await supabase
      .from("wallet_transactions")
      .select("*")
      .eq("user_id", user.id)
      .eq("user_type", "mua")
      .order("created_at", { ascending: false });

    if (transactionsRes.error) {
      console.error("MUA WALLET TRANSACTIONS ERROR:", transactionsRes.error);
    }

    setWallet(walletData as MuaWallet);
    setTransactions((transactionsRes.data as WalletTransaction[]) || []);
    const { data: debtRows, error: debtError } = await supabase
      .from("mua_debts")
      .select("id, booking_id, original_amount, remaining_amount, status, reason, created_at")
      .eq("mua_id", user.id)
      .in("status", ["outstanding", "partially_recovered"])
      .order("created_at", { ascending: false });
    if (debtError) console.error("MUA DEBTS ERROR:", debtError);
    setDebts((debtRows as WalletDebt[]) || []);

    const { data: repaymentRows, error: repaymentError } = await supabase
      .from("mua_debt_repayments")
      .select("id, booking_id, amount, repayment_method, transfer_reference, created_at")
      .eq("mua_id", user.id)
      .order("created_at", { ascending: false });
    if (repaymentError) console.error("MUA DEBT REPAYMENTS ERROR:", repaymentError);
    setRepayments((repaymentRows as DebtRepayment[]) || []);
    setLoading(false);
  }

  const filteredTransactions = useMemo(() => {
    const query = search.toLowerCase();

    return transactions.filter((transaction) => {
      const matchesSearch =
        transaction.transaction_type.toLowerCase().includes(query) ||
        transaction.status.toLowerCase().includes(query) ||
        (transaction.description || "").toLowerCase().includes(query) ||
        (transaction.booking_id || "").toLowerCase().includes(query);

      const matchesFilter =
        filter === "all" || transaction.transaction_type === filter;

      return matchesSearch && matchesFilter;
    });
  }, [transactions, search, filter]);

  function formatMoney(value: number | string | null | undefined) {
    return `EGP ${Number(value || 0).toLocaleString()}`;
  }

  function formatDate(date: string | null) {
    if (!date) return "—";
    return new Date(date).toLocaleDateString();
  }

  function cleanText(value: string) {
    return value.replaceAll("_", " ");
  }

  function statusClass(status: string) {
    if (status === "paid" || status === "approved" || status === "completed") {
      return "bg-green-50 text-green-700";
    }

    if (status === "rejected" || status === "failed" || status === "cancelled") {
      return "bg-red-50 text-red-700";
    }

    if (status === "pending") {
      return "bg-amber-50 text-amber-700";
    }

    return "bg-[#f3f0f5] text-[#6f6077]";
  }

  return (
    <section className="space-y-6">
      <div className="rounded-[2rem] border border-[#eadff5] bg-white p-6 shadow-sm sm:p-8">
        <p className="text-xs uppercase tracking-[0.22em] text-purple-700">
          mua wallet
        </p>

        <h1 className="mt-3 text-5xl font-light leading-[0.9] tracking-[-0.08em] text-[#171018] sm:text-7xl">
          Wallet
        </h1>

        <p className="mt-4 max-w-2xl text-sm leading-7 text-[#6f6077]">
          Track your Beaura earnings, payout requests, frozen balance, and
          completed withdrawals.
        </p>
      </div>

      {loadError && (
        <div className="rounded-[2rem] border border-red-200 bg-red-50 p-5 text-sm text-red-700">
          <p className="font-medium">Could not load wallet.</p>
          <p className="mt-1">{loadError}</p>
        </div>
      )}

      {loading ? (
        <div className="rounded-[2rem] border border-[#eadff5] bg-white p-10 text-center text-sm text-[#6f6077]">
          Loading wallet...
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <Stat
              label="Available"
              value={formatMoney(wallet?.available_balance)}
              icon={<Wallet size={17} />}
            />
            <Stat
              label="Pending"
              value={formatMoney(wallet?.pending_balance)}
              icon={<Clock size={17} />}
            />
            <Stat
              label="Frozen"
              value={formatMoney(wallet?.frozen_balance)}
              icon={<Wallet size={17} />}
            />
            <Stat
              label="Total earned"
              value={formatMoney(wallet?.total_earned)}
              icon={<ArrowDownToLine size={17} />}
            />
            <Stat
              label="Withdrawn"
              value={formatMoney(wallet?.total_withdrawn)}
              icon={<ArrowDownToLine size={17} />}
            />
          </div>

          {debts.length > 0 && (
            <section className="rounded-[2rem] border border-amber-200 bg-amber-50 p-6">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div><p className="text-xs font-medium uppercase tracking-[0.16em] text-amber-800">Cancellation balance</p><h2 className="mt-2 text-2xl font-medium text-amber-950">Outstanding debt</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-amber-900">You can continue accepting bookings. Beaura automatically recovers outstanding cancellation debt from future earnings before those earnings become available for withdrawal.</p></div>
                <p className="text-2xl font-semibold text-amber-950">{formatMoney(debts.reduce((sum, debt) => sum + Number(debt.remaining_amount || 0), 0))}</p>
              </div>
              <div className="mt-4 space-y-2">{debts.map((debt) => <div key={debt.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-white/70 p-3 text-sm"><span className="text-amber-950">Booking #{debt.booking_id.slice(0, 8)} · {debt.reason}</span><strong className="text-amber-950">{formatMoney(debt.remaining_amount)} remaining</strong></div>)}</div>
            </section>
          )}

          <div className="grid gap-6">
            <section className="space-y-5">
              <div className="rounded-[2rem] border border-[#eadff5] bg-white p-5 shadow-sm">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <h2 className="text-2xl font-light tracking-[-0.05em] text-[#171018]">
                      Wallet activity
                    </h2>

                    <p className="mt-2 text-sm leading-6 text-[#6f6077]">
                      Earnings, balance adjustments, freezes, and debt recoveries.
                    </p>
                  </div>

                </div>

                <div className="mt-5 flex flex-col gap-4">
                  <div className="relative">
                    <Search
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-[#8a7d91]"
                      size={17}
                    />

                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search transactions..."
                      className="h-12 w-full rounded-full border border-[#eadff5] bg-[#fffafc] pl-11 pr-4 text-sm outline-none focus:border-purple-500"
                    />
                  </div>

                  <div className="flex gap-2 overflow-x-auto rounded-full border border-[#eadff5] bg-[#fffafc] p-2">
                    {(
                      [
                        "all",
                        "earning",
                        "payout_request",
                        "payout_completed",
                        "freeze",
                        "unfreeze",
                      ] as Filter[]
                    ).map((value) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setFilter(value)}
                        className={`whitespace-nowrap rounded-full px-4 py-2 text-sm capitalize ${
                          filter === value
                            ? "bg-[#171018] text-white"
                            : "text-[#6f6077] hover:bg-[#f7efff]"
                        }`}
                      >
                        {cleanText(value)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {filteredTransactions.length === 0 ? (
                <div className="rounded-[2rem] border border-dashed border-[#eadff5] bg-white p-12 text-center">
                  <h2 className="text-2xl font-light tracking-[-0.05em]">
                    No wallet activity yet.
                  </h2>

                  <p className="mt-3 text-sm text-[#6f6077]">
                    Earnings will appear here after completed bookings.
                  </p>
                </div>
              ) : (
                filteredTransactions.map((transaction) => (
                  <article
                    key={transaction.id}
                    className="rounded-[2rem] border border-[#eadff5] bg-white p-5 shadow-sm"
                  >
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <p className="text-xs uppercase tracking-[0.16em] text-purple-700">
                          {cleanText(transaction.transaction_type)}
                        </p>

                        <h3 className="mt-2 text-2xl font-light tracking-[-0.05em] text-[#171018]">
                          {formatMoney(transaction.amount)}
                        </h3>

                        <p className="mt-2 text-sm leading-6 text-[#6f6077]">
                          {transaction.description || "No description"}
                        </p>

                        <p className="mt-2 text-xs text-[#8a7d91]">
                          {formatDate(transaction.created_at)}
                        </p>
                      </div>

                      <span
                        className={`w-fit rounded-full px-3 py-1 text-xs font-medium capitalize ${statusClass(
                          transaction.status
                        )}`}
                      >
                        {cleanText(transaction.status)}
                      </span>
                    </div>
                  </article>
                ))
              )}
            </section>

            <section className="rounded-[2rem] border border-[#eadff5] bg-white p-5 shadow-sm">
              <div>
                <p className="text-xs uppercase tracking-[0.18em] text-purple-700">Debt repayment history</p>
                <h2 className="mt-2 text-2xl font-light tracking-[-0.05em] text-[#171018]">Recovered by Beaura</h2>
                <p className="mt-2 text-sm leading-6 text-[#6f6077]">Every direct repayment and future-deposit deduction stays recorded here.</p>
              </div>
              <div className="mt-6 space-y-3">
                {repayments.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-[#eadff5] p-5 text-sm text-[#6f6077]">No debt repayments recorded.</p>
                ) : repayments.map((repayment) => (
                  <div key={repayment.id} className="rounded-2xl border border-[#eadff5] bg-[#fffafc] p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-[#171018]">{formatMoney(repayment.amount)}</p>
                        <p className="mt-1 text-xs capitalize text-[#6f6077]">{cleanText(repayment.repayment_method)}</p>
                        <p className="mt-1 text-xs text-[#8a7d91]">Booking #{repayment.booking_id.slice(0,8)} · {formatDate(repayment.created_at)}</p>
                        {repayment.transfer_reference&&<p className="mt-1 text-xs text-[#8a7d91]">Reference: {repayment.transfer_reference}</p>}
                      </div>
                      <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-medium text-green-700">Recorded</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </>
      )}

      <style jsx>{`
        .input {
          width: 100%;
          border-radius: 1rem;
          border: 1px solid #eadff5;
          background: #fffafc;
          padding: 0 1rem;
          font-size: 0.875rem;
          color: #171018;
          outline: none;
        }

        input.input,
        select.input {
          height: 48px;
        }

        textarea.input {
          padding-top: 0.75rem;
          padding-bottom: 0.75rem;
        }

        .input:focus {
          border-color: #a855f7;
        }
      `}</style>
    </section>
  );
}

function Stat({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-[2rem] border border-[#eadff5] bg-white p-5 shadow-sm">
      <div className="grid h-10 w-10 place-items-center rounded-2xl bg-[#f7efff] text-purple-700">
        {icon}
      </div>

      <p className="mt-4 text-xs uppercase tracking-[0.16em] text-[#8a7d91]">
        {label}
      </p>

      <h2 className="mt-2 break-words text-2xl font-light tracking-[-0.06em] text-[#171018]">
        {value}
      </h2>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-2">
      <span className="text-xs uppercase tracking-[0.18em] text-[#8a7d91]">
        {label}
      </span>
      {children}
    </label>
  );
}