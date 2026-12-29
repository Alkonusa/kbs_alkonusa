/** Error aplikasi dengan status HTTP; dipetakan server action ke pesan UI Bahasa Indonesia. */
export class AppError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}

/** Padanan `toErrorResponse` untuk aplikasi standalone: pesan aman ditampilkan ke pengguna. */
export function toErrorResponse(err: unknown): { status: number; message: string } {
  if (err instanceof AppError) return { status: err.status, message: err.message };
  return { status: 500, message: "Terjadi kesalahan pada server. Silakan coba lagi." };
}

export const notFound = () => new AppError(404, "Data tidak ditemukan.");
export const forbidden = (msg = "Peran Anda tidak diizinkan melakukan aksi ini.") => new AppError(403, msg);
export const conflict = (msg: string) => new AppError(409, msg);
export const unprocessable = (msg: string) => new AppError(422, msg);
