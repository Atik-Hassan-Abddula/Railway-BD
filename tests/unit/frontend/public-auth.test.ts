import { describe, expect, it } from "vitest";
import { ROLES } from "@/config/roles.config";
import {
  canAccessAdminDashboard,
  getDashboardPath,
  getPostLoginPath,
  normalizeSessionRole,
  safeNextPath,
  toSessionUser,
} from "@/lib/auth-navigation";
import {
  toSignUpPayload,
  validateLoginForm,
  validateRegisterForm,
} from "@/lib/auth-form";
import { avatarInitial, displayEmail, displayName } from "@/lib/user-display";

const validRegistration = {
  name: "Rahim Uddin",
  email: "Rahim@Example.com",
  password: "password123",
  confirmPassword: "password123",
};

describe("role-aware navigation", () => {
  it("sends passengers home and staff to the admin workspace", () => {
    expect(getPostLoginPath(ROLES.PASSENGER)).toBe("/");
    expect(getPostLoginPath(null)).toBe("/");
    expect(getPostLoginPath(undefined)).toBe("/");

    for (const role of [
      ROLES.ADMIN,
      ROLES.SUPER_ADMIN,
      ROLES.STATION_MANAGER,
      ROLES.TICKET_CHECKER,
    ]) {
      expect(getPostLoginPath(role)).toBe("/admin");
    }
  });

  it("only exposes the dashboard link to roles the admin layout admits", () => {
    expect(canAccessAdminDashboard(ROLES.PASSENGER)).toBe(false);
    expect(canAccessAdminDashboard(null)).toBe(false);

    for (const role of [
      ROLES.ADMIN,
      ROLES.SUPER_ADMIN,
      ROLES.STATION_MANAGER,
      ROLES.TICKET_CHECKER,
    ]) {
      expect(canAccessAdminDashboard(role)).toBe(true);
    }
  });

  it("routes each role to its own dashboard", () => {
    expect(getDashboardPath(ROLES.PASSENGER)).toBe("/dashboard");
    expect(getDashboardPath(ROLES.SUPER_ADMIN)).toBe("/admin");
    expect(getDashboardPath(ROLES.ADMIN)).toBe("/admin");
    expect(getDashboardPath(ROLES.STATION_MANAGER)).toBe("/admin");
    expect(getDashboardPath(ROLES.TICKET_CHECKER)).toBe("/admin");
    expect(getDashboardPath(null)).toBe("/login");
  });

  it("accepts only same-origin return paths", () => {
    expect(safeNextPath("/book/abc?journeyDate=2030-01-01")).toBe(
      "/book/abc?journeyDate=2030-01-01",
    );
    expect(safeNextPath("/dashboard")).toBe("/dashboard");
    expect(safeNextPath("https://evil.example")).toBeNull();
    expect(safeNextPath("//evil.example/path")).toBeNull();
    expect(safeNextPath("/login?next=/dashboard")).toBeNull();
    expect(safeNextPath("dashboard")).toBeNull();
    expect(safeNextPath(null)).toBeNull();
  });

  it("prefers a safe return path over the role default after login", () => {
    expect(getPostLoginPath(ROLES.PASSENGER, "/book/abc")).toBe("/book/abc");
    expect(getPostLoginPath(ROLES.PASSENGER, "https://evil.example")).toBe("/");
    expect(getPostLoginPath(ROLES.SUPER_ADMIN, "/book/abc")).toBe("/book/abc");
    expect(getPostLoginPath(ROLES.SUPER_ADMIN)).toBe("/admin");
  });

  it("normalizes unknown roles to the passenger default", () => {
    expect(normalizeSessionRole("ADMIN")).toBe(ROLES.ADMIN);
    expect(normalizeSessionRole("HACKER")).toBe(ROLES.PASSENGER);
    expect(normalizeSessionRole(undefined)).toBe(ROLES.PASSENGER);
  });

  it("reads only the fields the UI needs from the session user", () => {
    expect(toSessionUser(null)).toBeNull();
    expect(toSessionUser({ name: "A", email: "a@example.com", role: "ADMIN" })).toEqual({
      name: "A",
      email: "a@example.com",
      role: ROLES.ADMIN,
    });
    expect(toSessionUser({ name: 42, email: null, role: "NOPE" })).toEqual({
      name: "",
      email: "",
      role: ROLES.PASSENGER,
    });
  });
});

describe("login form validation", () => {
  it("requires an email and password", () => {
    expect(validateLoginForm({ email: "", password: "" })).toEqual({
      email: "Email is required.",
      password: "Password is required.",
    });
  });

  it("rejects a malformed email", () => {
    expect(validateLoginForm({ email: "not-an-email", password: "secret" })).toEqual({
      email: "Enter a valid email address.",
    });
  });

  it("accepts valid credentials", () => {
    expect(validateLoginForm({ email: "user@example.com", password: "secret" })).toEqual({});
  });
});

describe("registration form validation", () => {
  it("accepts a complete matching form", () => {
    expect(validateRegisterForm(validRegistration)).toEqual({});
  });

  it("requires matching password confirmation", () => {
    expect(
      validateRegisterForm({ ...validRegistration, confirmPassword: "password124" }),
    ).toEqual({ confirmPassword: "Passwords do not match." });
  });

  it("enforces the backend password bounds", () => {
    expect(validateRegisterForm({ ...validRegistration, password: "short", confirmPassword: "short" }))
      .toMatchObject({ password: "Password must be at least 8 characters." });
    expect(
      validateRegisterForm({
        ...validRegistration,
        password: "a".repeat(129),
        confirmPassword: "a".repeat(129),
      }),
    ).toMatchObject({ password: "Password must be at most 128 characters." });
  });

  it("validates name and email", () => {
    expect(
      validateRegisterForm({ ...validRegistration, name: " ", email: "bad" }),
    ).toMatchObject({
      name: "Full name is required.",
      email: "Enter a valid email address.",
    });
  });
});

describe("sign-up payload", () => {
  it("sends only Better Auth fields - never a role or confirmPassword", () => {
    const payload = toSignUpPayload({
      ...validRegistration,
      name: "  Rahim Uddin ",
      email: " Rahim@Example.com ",
    });

    expect(payload).toEqual({
      name: "Rahim Uddin",
      email: "rahim@example.com",
      password: "password123",
    });
    expect(Object.keys(payload).sort()).toEqual(["email", "name", "password"]);
    expect(payload).not.toHaveProperty("role");
    expect(payload).not.toHaveProperty("confirmPassword");
  });
});

describe("user display fallbacks", () => {
  it("uses the first letter of the name", () => {
    expect(avatarInitial("rahim")).toBe("R");
    expect(avatarInitial("  Uddin")).toBe("U");
  });

  it("falls back safely when identity is missing", () => {
    expect(avatarInitial("")).toBe("U");
    expect(avatarInitial(null)).toBe("U");
    expect(avatarInitial(undefined)).toBe("U");
    expect(displayName("  ")).toBe("RailWay BD user");
    expect(displayEmail("")).toBe("Signed in");
    expect(displayName(" Rahim ")).toBe("Rahim");
    expect(displayEmail(" a@example.com ")).toBe("a@example.com");
  });
});
