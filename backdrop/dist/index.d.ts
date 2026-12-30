export type Strength = "whisper" | "soft" | "medium" | "strong";
export type LookName = "mist" | "slate" | "slate-night" | "dusk" | "storm" | "haze" | "frost" | "snow" | "abyss" | "graphite";
export interface Look { about: string; top: string; mid: string; foot: string; base?: string; ink: "dark" | "light";
  strength: Strength; card: string; cardPaper: string; cardLine: string; edge: string; shadow: string; on: string; onFaint: string; dark?: LookName; }
export declare const VERSION: string;
export declare const LOOKS: Record<LookName, Look>;
export declare const STRENGTHS: Record<Strength, { dark: number; light: number }>;
export declare const DEFAULT_LOOK: LookName;
export type PresetId = "mist" | "mist-lit" | "haze" | "frost" | "snow" | "slate" | "slate-lit" | "storm" | "night" | "plain";
export interface PresetHalf { look: LookName; strength: Strength | "plain"; above?: boolean; }
export interface Preset { id: PresetId; name: string; about: string; light: PresetHalf; dark: PresetHalf; }
export declare const PRESETS: Preset[];
export declare const DEFAULT_PRESET: PresetId;
export declare function presetClass(id?: PresetId): string;
export declare function presetSwatch(id?: PresetId, dark?: boolean): string;
export declare function tile(strength?: Strength, ink?: "dark" | "light"): string;
export declare function light(look?: LookName, above?: boolean): string;
export declare function background(look?: LookName, strength?: Strength, above?: boolean): string;
export declare function nativeGround(look?: LookName, above?: boolean): { backgroundColor: string; experimental_backgroundImage?: string };
export declare function cdn(version?: string, file?: string): string;
