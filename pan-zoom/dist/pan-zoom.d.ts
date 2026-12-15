export declare const VERSION: string;
export interface Profile { id: 'A' | 'B' | 'C' | 'D' | 'E' | 'F'; name: string; line: string; help: string }
export interface Choice { profile: Profile['id']; pinch: boolean; mode: 'zoom' | 'move' }
export declare const PROFILES: Profile[];
export declare const DEFAULTS: Choice;
export interface WheelLike { deltaX: number; deltaY: number; deltaMode: number; ctrlKey: boolean; metaKey?: boolean }
export interface WheelState extends Choice { ctrlHeld?: boolean; zHeld?: boolean; pageH?: number }
export declare function wheelAction(ev: WheelLike, st: WheelState): { zoom: number } | { dx: number; dy: number } | { none: true };
export declare function profileById(id: string): Profile;
export declare function loadChoice(app: string, store?: Storage): Choice;
export declare function saveChoice(app: string, choice: Choice, store?: Storage): void;
export interface Options {
  app: string;
  zoomAt(factor: number, x: number, y: number): void;
  moveBy(dx: number, dy: number): void;
  fit(): void;
  zoomTo?(target: EventTarget): boolean;
  drag?: 'any' | 'space';
  keys?: boolean;
  arrows?: boolean;
  ignore?(ev: Event): boolean;
  onUser?(ev: Event): void;
  picker?: false | Element;
  dark?: 'auto' | false;
}
export interface Controls {
  readonly choice: Choice;
  setProfile(id: Profile['id']): void;
  setPinch(on: boolean): void;
  help(): string;
  zoomIn(): void;
  zoomOut(): void;
  on(fn: (c: Controls) => void): () => void;
  destroy(): void;
}
export declare function panZoom(board: HTMLElement, opts: Options): Controls;
export default panZoom;
