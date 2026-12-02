"use client";

import { Eye, EyeOff, LockKeyhole, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ErrorAlert, PrimaryButton, Spinner } from "@/components/ui";
import { useLanguage } from "@/components/language-provider";
import { apiRequest, ApiClientError } from "@/lib/client-api";

export function AdminLogin() {
  const router = useRouter();
  const { t } = useLanguage();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!password || loading) return;
    setLoading(true);
    setError(null);

    try {
      await apiRequest("/api/admin/login", {
        method: "POST",
        json: { password },
      });
      router.replace("/admin");
    } catch (loginError) {
      if (loginError instanceof ApiClientError) {
        if (loginError.code === "RATE_LIMITED" || loginError.code === "INVALID_PASSWORD") {
          setError(loginError.message);
        } else {
          setError(loginError.message || t("error.generic"));
        }
      } else {
        setError(t("error.network"));
      }
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-10">
      <div className="animate-fade-up rounded-[30px] border border-slate-100 bg-white p-6 shadow-soft sm:p-8">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-600 text-white shadow-lg shadow-brand-600/20">
          <LockKeyhole className="h-7 w-7" aria-hidden />
        </div>
        <h1 className="mt-5 text-center text-2xl font-extrabold tracking-tight text-slate-950">
          Shop Admin
        </h1>
        <p className="mt-1.5 text-center text-sm font-medium leading-6 text-slate-500">
          AutoPrint manage karne ke liye password dalo.
        </p>

        {error && (
          <div className="mt-5">
            <ErrorAlert message={error} onDismiss={() => setError(null)} />
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6">
          <label htmlFor="admin-password" className="mb-2 block text-sm font-bold text-slate-800">
            Password
          </label>
          <div className="relative">
            <input
              id="admin-password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              autoFocus
              required
              className="h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 pr-12 text-base font-semibold text-slate-900 outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
              placeholder="Password"
            />
            <button
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              className="absolute right-1.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 focus:outline-none focus-visible:ring-4 focus-visible:ring-slate-100"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          <PrimaryButton type="submit" disabled={loading || !password} className="mt-4 w-full">
            {loading ? <Spinner className="h-5 w-5" /> : <ShieldCheck className="h-5 w-5" aria-hidden />}
            {loading ? "Login ho raha hai..." : "Login Karo"}
          </PrimaryButton>
        </form>

        <p className="mt-5 flex items-start justify-center gap-1.5 text-center text-[11px] font-medium leading-5 text-slate-400">
          <LockKeyhole className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          Sirf shop owner ke liye. Login attempts rate-limited hain.
        </p>
      </div>
    </main>
  );
}
