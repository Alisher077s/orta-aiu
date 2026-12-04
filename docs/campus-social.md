# ORTA: campus and social release

The existing site and its D1/R2 bindings are reused. Migrations 0007 and 0008 add 8 tables (43 application tables total), post/reel format and bilingual event metadata. Migration 0007 deliberately uses ALTER TABLE ADD COLUMN for posts: it does not rebuild the parent table or delete likes/comments. Migration 0008 adds 11 sourced event records using deterministic IDs and INSERT OR IGNORE. Existing administrator entries remain intact.

## User-facing functions

- Feed: separate Publications/Reels tabs, search, following, bookmarks, newest/popular, paged infinite loading, comments and share links. Reels require one uploaded MP4/WebM, max 20 MB; ordinary posts accept up to four files. The existing per-account quota remains 100 MB. Near-viewport videos load metadata and play muted while at least 65% visible. Other players pause; background tabs pause. Reduced motion, data saving and the user's autoplay switch are respected. No video transcoding service for student uploads is claimed.
- Clubs and study rooms use the same substantive group model with different discovery pages: open/approved membership, leaders/moderators, posts, materials, events, questions, replies and accepted answers. Discussion content requires membership; administrators can moderate and archive groups. Deleting a discussion also deletes its replies and is explicitly confirmed in the product.
- Public portfolio is opt-in. The student selects bio, skills, projects and/or achievements; name, programme and avatar are always identified in the consent. No email, group, messages or payments are exposed. Revocation takes effect immediately; responses are not cached. The share URL and QR are generated locally.
- Internal event tickets have capacity, per-student uniqueness, cancellation, organizer-only one-time check-in and an attendance passport. Check-in is available from two hours before to 36 hours after the event start. The QR contains an opaque ticket ID, not student data; scan it with a camera/scanner and paste the code in the organizer panel. External event records cannot issue ORTA tickets; registration remains with the organizer. Attendance does not fabricate XP.
- Time exchange has a named partner, equal minutes on both sides, an offer and a request. The recipient accepts; each student independently confirms receiving assistance. Both confirmations complete the exchange. No money or XP is generated. A partially confirmed exchange cannot simply be cancelled.
- GitHub: public repository files, plaintext README and last five commits, fetched server-side only from api.github.com. Private repositories and Git pushes from ORTA are not implemented. Push from VS Code to GitHub; the read cache expires after five minutes. Binary or over-100 KB files are opened on GitHub. Folder listings cap at 200 entries.

## Installation

The manifest, PNG/maskable/Apple icons and service worker make ORTA installable in compatible browsers. Android Chrome: Install application / Add to Home screen. iPhone Safari: Share → Add to Home Screen. The browser decides whether the native install prompt is available. The in-app browser may show manual instructions. No App Store build is provided.

Only explicit public icon/offline assets enter Cache Storage. API responses, uploads, private pages and account data are never cached by the worker. Offline navigation displays a bilingual fallback; user actions require internet. No background payment or message queue is created.

## Real campus and events

Sources, exact URLs, captions and photo provenance are in public/images/aiu-real/sources.json and public/images/events/sources.json. Ten real AIU photographs replace sketch imagery. The official AIU video is explicitly labelled as an archive from 2022 and optimized to 720p H.264/AAC; it loads on click. The event collection was checked on 5 November 2026. Upcoming and past filters use real dates and event end dates. Date-only announcements do not invent a start time. Source links remain visible, and administrators can edit records and upload their own covers. Event ingestion is curated, not an automatic news scraper.

## Validation and operation

Run npm run typecheck, npm test and npm run local. The latter builds, applies only new local migrations and starts the server. Live database export is still under Administration → Database. Its SQL contains the complete application schema and data; restore it into a new SQLite file, not an existing database. Uploaded media remain in R2 and are not included in a SQL export. Existing accounts are preserved on deployment.

191 automated tests pass. Tests cover migration preservation, authorization, private/public separation, capacities, idempotency, state transitions, GitHub request boundaries, RU/KZ dates and no private PWA caching. Additional browser checks cover desktop/mobile layouts, login, likes, comments, reels autoplay/scroll pause, group answers, public portfolio and installation help. A live local SQL export was restored into a fresh database: 43 tables, integrity_check=ok, no foreign-key errors.

Production email and an external LLM still require their provider credentials. Payments remain the previously agreed sandbox. This release does not claim real Kaspi processing or a complete offline social network.
