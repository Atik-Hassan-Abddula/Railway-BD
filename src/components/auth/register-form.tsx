"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signUp } from "@/lib/auth-client";
import { toSignUpPayload, validateRegisterForm } from "@/lib/auth-form";
import type { FieldErrors } from "@/lib/api-errors";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";

function PasswordToggle({
  shown,
  onToggle,
}: {
  shown: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={shown}
      aria-label={shown ? "Hide password" : "Show password"}
      className="rounded px-1.5 py-1 text-xs font-medium text-slate-400 transition-colors hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
    >
      {shown ? "Hide" : "Show"}
    </button>
  );
}

export interface RegisterFormProps {
  /** Hide the built-in heading/description when the page provides its own. */
  showHeader?: boolean;
}

export function RegisterForm({ showHeader = true }: RegisterFormProps = {}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError(null);

    const values = { name, email, password, confirmPassword };
    const validation = validateRegisterForm(values);
    setFieldErrors(validation);
    if (Object.keys(validation).length > 0) return;

    setLoading(true);

    try {
      const result = await signUp.email(toSignUpPayload(values));
      if (result.error) {
        const message =
          typeof result.error.message === "string" && result.error.message
            ? result.error.message
            : "Could not create your account.";
        setError(message);
        toast.error(message);
        return;
      }
      setSuccess(true);
      toast.success("Account created successfully.");
    } catch {
      const message =
        "Could not create your account. Check your connection and try again.";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-semibold text-white">Account created</h1>
          <p className="mt-1 text-sm text-slate-400">
            Your RailWay BD account is ready to use.
          </p>
        </div>

        <Alert variant="success">Registration completed successfully.</Alert>

        <p className="text-sm leading-6 text-slate-400">
          Public registration creates a Passenger account. Railway staff roles are
          assigned by administrators.
        </p>

        <Button onClick={() => router.push("/")} className="w-full">
          Go to homepage
        </Button>

        <p className="text-center text-sm text-slate-400">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-medium text-blue-400 transition-colors hover:text-blue-300"
          >
            Sign in
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className={showHeader ? "space-y-5" : "space-y-4"} noValidate>
      {showHeader ? (
        <div>
          <h1 className="text-xl font-semibold text-white">Create your account</h1>
          <p className="mt-1 text-sm text-slate-400">
            Register to plan journeys and manage your bookings.
          </p>
        </div>
      ) : null}

      {error ? <Alert variant="error">{error}</Alert> : null}

      <Input
        label="Full name"
        name="name"
        autoComplete="name"
        required
        minLength={2}
        maxLength={100}
        value={name}
        onChange={(event) => setName(event.target.value)}
        error={fieldErrors.name}
        placeholder="e.g. Rahim Uddin"
        disabled={loading}
      />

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
        autoComplete="new-password"
        required
        minLength={8}
        maxLength={128}
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        error={fieldErrors.password}
        hint="8-128 characters."
        placeholder="••••••••"
        disabled={loading}
        trailing={
          <PasswordToggle
            shown={showPassword}
            onToggle={() => setShowPassword((shown) => !shown)}
          />
        }
      />

      <Input
        label="Confirm password"
        name="confirmPassword"
        type={showPassword ? "text" : "password"}
        autoComplete="new-password"
        required
        minLength={8}
        maxLength={128}
        value={confirmPassword}
        onChange={(event) => setConfirmPassword(event.target.value)}
        error={fieldErrors.confirmPassword}
        placeholder="••••••••"
        disabled={loading}
        trailing={
          <PasswordToggle
            shown={showPassword}
            onToggle={() => setShowPassword((shown) => !shown)}
          />
        }
      />

      <Button type="submit" loading={loading} className="w-full">
        Create account
      </Button>

      <p className="text-center text-xs text-slate-500">
        Email verification is not required in this build.
      </p>

      <div className="space-y-2 text-center text-sm">
        <p className="text-slate-400">
          Already registered?{" "}
          <Link
            href="/login"
            className="font-medium text-blue-400 transition-colors hover:text-blue-300"
          >
            Sign in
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
