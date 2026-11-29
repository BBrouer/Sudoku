export interface Env {
  DB: D1Database;
  ASSETS?: Fetcher;
  /** Resend API key (Worker secret). */
  RESEND_API_KEY?: string;
  /** Sender, e.g. "Sudoku <sudoku@brouer.com>"; the domain must be verified in Resend. */
  MAIL_FROM: string;
  /** "true" only in local development and tests: returns sign-in codes instead of emailing them. */
  DEV_LOGIN?: string;
}
