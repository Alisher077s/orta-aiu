declare namespace Cloudflare {
  interface Env {
    ORTA_SETUP_TOKEN?: string;
    DB?: D1Database;
    BUCKET?: R2Bucket;

    ANTHROPIC_API_KEY?: string;
    ANTHROPIC_MODEL?: string;

    OPENAI_API_KEY?: string;
    OPENAI_MODEL?: string;

    RESEND_API_KEY?: string;
    ORTA_MAIL_FROM?: string;
  }
}