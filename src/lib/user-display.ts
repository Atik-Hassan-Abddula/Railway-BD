/** Safe display fallbacks - never invent a profile image or identity. */

export function avatarInitial(name?: string | null): string {
  const initial = name?.trim().charAt(0);
  return initial ? initial.toUpperCase() : "U";
}

export function displayName(name?: string | null): string {
  const trimmed = name?.trim();
  return trimmed ? trimmed : "RailWay BD user";
}

export function displayEmail(email?: string | null): string {
  const trimmed = email?.trim();
  return trimmed ? trimmed : "Signed in";
}
