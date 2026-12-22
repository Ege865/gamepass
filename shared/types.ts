export type Platform = 'web' | 'windows' | 'macos' | 'linux';

export interface GameSummary {
  id: number; slug: string; title: string; short: string; price: number; // kuruş/cent
  genres: string[]; platforms: Platform[]; cover: string; shots: string[];
  studio: string; sales: number; releasedAt: number;
}
export interface GameDetail extends GameSummary {
  description: string; version: string; buildSize: number; web: boolean; updatedAt: number;
}
export interface Me { id: number; name: string; email: string; balance: number; studio: string | null; owned: number[]; createdAt: number }
export interface LibraryItem extends GameDetail { purchasedAt: number; paid: number }
export interface LedgerRow { id: number; kind: 'grant' | 'purchase' | 'sale'; amount: number; title: string | null; slug: string | null; at: number }
export interface Shot { id: number; url: string }
export interface DevGame {
  id: number; slug: string; title: string; short: string; description: string; genres: string[]; platforms: Platform[];
  price: number; version: string; status: 'draft' | 'published'; cover: string | null; shots: Shot[];
  build: { name: string; size: number; web: boolean } | null; sales: number; revenue: number; updatedAt: number;
}
export type GameFields = Partial<Pick<DevGame, 'title' | 'short' | 'description' | 'genres' | 'platforms' | 'price' | 'version'>>;
export interface RegisterInput { name: string; email: string; password: string; studio?: string }

export type FieldErrors = Record<string, string>;
export class ApiError extends Error {
  constructor(message: string, public status = 400, public fields: FieldErrors = {}) { super(message); }
}

/** Arayüzün konuştuğu tek kapı. Sunucu ve tarayıcı içi önizleme aynı sözleşmeyi uygular. */
export interface Api {
  me(): Promise<Me | null>;
  register(i: RegisterInput): Promise<Me>;
  login(email: string, password: string): Promise<Me>;
  logout(): Promise<void>;
  becomeDeveloper(studio: string): Promise<Me>;
  games(): Promise<GameSummary[]>;
  game(slug: string): Promise<GameDetail>;
  buy(id: number, price: number): Promise<Me>;
  library(): Promise<LibraryItem[]>;
  ledger(): Promise<LedgerRow[]>;
  playUrl(id: number): Promise<string>;
  downloadUrl(id: number): string | null;
  devGames(): Promise<DevGame[]>;
  devGame(id: number): Promise<DevGame>;
  createGame(title: string): Promise<DevGame>;
  updateGame(id: number, f: GameFields): Promise<DevGame>;
  uploadCover(id: number, f: File, on: (p: number) => void): Promise<DevGame>;
  addShot(id: number, f: File, on: (p: number) => void): Promise<DevGame>;
  removeShot(id: number, shot: number): Promise<DevGame>;
  uploadBuild(id: number, f: File, on: (p: number) => void): Promise<DevGame>;
  setPublished(id: number, on: boolean): Promise<DevGame>;
  deleteGame(id: number): Promise<void>;
}
