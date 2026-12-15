"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient, signIn } from "@/lib/auth-client";
import { getPostLoginPath, normalizeSessionRole } from "@/lib/auth-navigation";
import { validateLoginForm } from "@/lib/auth-form";
import type { FieldErrors } from "@/lib/api-errors";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";

export interface LoginFormProps {
  /** Validated same-origin path to return to after sign-in. */
  nextPath?: string | null;
  /** Hide the built-in heading/description when the page provides its own. */
  showHeader?: boolean;
}

export function LoginForm({ nextPath = null, showHeader = true }: LoginFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError(null);

    const validation = validateLoginForm({ email, password });
    setFieldErrors(validation);
    if (Object.keys(validation).length > 0) return;

    setLoading(true);

    try {
      const result = await signIn.email({ email: email.trim(), password });
      if (result.error) {
        const message =
          typeof result.error.message === "string" && result.error.message
            ? result.error.message
            : "Invalid email or password.";
        setError(message);
        toast.error(message);
        return;
      }

      // Read the role from the real session for navigation only.
      // Backend guards remain the authorization boundary.
      let role: unknown;
      try {
        const session = await authClient.getSession();
        role = (session.data?.user as { role?: unknown } | undefined)?.role;
      } catch {
        role = undefined;
      }

      toast.success("Signed in successfully.");
      router.push(getPostLoginPath(normalizeSessionRole(role), nextPath));
      router.refresh();
    } catch {
      const message = "Could not sign in. Check your connection and try again.";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className={showHeader ? "space-y-5" : "space-y-4"} noValidate>
      {showHeader ? (
        <div>
          <h1 className="text-xl font-semibold text-white">Sign in</h1>
          <p className="mt-1 text-sm text-slate-400">
            Access your RailWay BD account and workspace.
          </p>
        </div>
      ) : null}

      {error ? <Alert variant="error">{error}</Alert> : null}

      <Input
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        required
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={fieldErrors.email}
        placeholder="you@example.com"
        disabled={loading}
      />

      <Input
        label="Password"
        name="password"
        type={showPassword ? "text" : "password"}
        autoComplete="current-password"
        required
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        error={fieldErrors.password}
        placeholder="••••••••"
        disabled={loading}
        trailing={
          <button
            type="button"
            onClick={() => setShowPassword((shown) => !shown)}
            aria-pressed={showPassword}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="rounded px-1.5 py-1 text-xs font-medium text-slate-400 transition-colors hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
          >
            {showPassword ? "Hide" : "Show"}
          </button>
        }
      />

      <Button type="submit" loading={loading} className="w-full">
        Sign in
      </Button>

      <div className="space-y-2 text-center text-sm">
        <p className="text-slate-400">
          New to RailWay BD?{" "}
          <Link
            href="/register"
            className="font-medium text-blue-400 transition-colors hover:text-blue-300"
          >
            Create an account
          </Link>
        </p>
        <p className="text-xs text-slate-500">
          <Link href="/" className="transition-colors hover:text-slate-300">
            ← Back to homepage
          </Link>
        </p>
      </div>
    </form>
  );
}
