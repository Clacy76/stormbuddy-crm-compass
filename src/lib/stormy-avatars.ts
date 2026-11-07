import classicArt from "@/assets/buddy-storm.png";

export type StormyAvatarId = "classic" | "tornado" | "superhero" | "lightning" | "vortex";

export interface StormyAvatar {
  id: StormyAvatarId;
  name: string;
  description: string;
  /** Approved artwork URL; null means the slot is waiting for supplied artwork. */
  art: string | null;
}

/**
 * Artwork slots. Only Classic has approved art today. To add approved artwork,
 * put the file in src/assets/stormy/ and import it here — never substitute unrelated images.
 */
export const STORMY_AVATARS: StormyAvatar[] = [
  { id: "classic", name: "Classic Cloud Stormy", description: "The original storm cloud buddy.", art: classicArt },
  { id: "tornado", name: "Tornado Stormy", description: "Swirling funnel with a yellow lightning bolt on the chest.", art: null },
  { id: "superhero", name: "Superhero Stormy", description: "Caped Stormy ready to save the roof.", art: null },
  { id: "lightning", name: "Lightning Cloud Stormy", description: "Charged-up cloud crackling with lightning.", art: null },
  { id: "vortex", name: "Turbo/Vortex Stormy", description: "High-speed vortex Stormy.", art: null },
];

export const DEFAULT_AVATAR: StormyAvatarId = "classic";
export const isAvatarId = (v: unknown): v is StormyAvatarId => STORMY_AVATARS.some((a) => a.id === v);

/** User choice wins, then the company default, then Classic. */
export function resolveAvatarId(userChoice: unknown, companyDefault: unknown): StormyAvatarId {
  if (isAvatarId(userChoice)) return userChoice;
  if (isAvatarId(companyDefault)) return companyDefault;
  return DEFAULT_AVATAR;
}

/** Artwork to show: the chosen avatar's art, or the Classic mascot while its slot is empty. */
export function avatarArt(id: StormyAvatarId): string {
  return STORMY_AVATARS.find((a) => a.id === id)?.art ?? classicArt;
}

export const avatarById = (id: StormyAvatarId) => STORMY_AVATARS.find((a) => a.id === id)!;
