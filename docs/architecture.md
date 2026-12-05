# Архитектура ORTA

## Компоненты

```mermaid
flowchart TD
 UI[React UI · RU / KZ] --> API[HTTP API · composition root]
 API --> Auth[AuthService]
 API --> Community[CommunityService]
 API --> Admin[AdminService]
 Auth --> Repo[Repository]
 Community --> Repo
 Admin --> Repo
 Repo --> DB[(SQLite / D1)]
```

## Данные

```mermaid
erDiagram
 users ||--o{ sessions : owns
 users ||--o{ projects : creates
 users ||--o{ offers : teaches
 projects ||--o{ applications : receives
 projects ||--o{ members : includes
 users ||--o{ applications : submits
 users ||--o{ members : joins
 offers ||--o{ meetings : schedules
 meetings ||--o{ reviews : receives
 users ||--o{ notifications : receives
 users ||--o{ audit : acts
 users ||--o{ invites : issues
```

`users` разделяет роль, подтверждение и блокировку. `settings` защищает однократный bootstrap; `limits` хранит счётчики попыток. Внешние ключи запрещают сироты; уникальные индексы предотвращают повторные заявки/членства/отзывы; CHECK ограничивают статусы, курс, оценку и размер команды.

## Подтверждение

```mermaid
stateDiagram-v2
 [*] --> pending: Регистрация
 pending --> approved: Личная проверка администратором
 pending --> rejected: Причина исправления
 rejected --> pending: Сохранение анкеты
 approved --> pending: Изменение данных об обучении
```

Одноразовое персональное приглашение после личной проверки позволяет сразу получить approved. Владение email отдельно не подтверждается. Блокировка действует независимо от этого автомата, удаляет сессии и запрещает вход.

## Встречи

```mermaid
stateDiagram-v2
 [*] --> pending: Запрос ученика
 pending --> confirmed: Подтверждение наставника
 pending --> cancelled: Отмена участником
 confirmed --> cancelled: Отмена участником
 confirmed --> completed: Наставник после окончания
 completed --> [*]
 cancelled --> [*]
```

Время хранится в ISO UTC; форма принимает время Астаны UTC+5. Интервал полуоткрытый: встреча в 14:00–15:00 не пересекается с 15:00–16:00. Pending тоже резервирует слот. Только участники completed могут оставить по одному отзыву.

## Транзакционная заявка

```mermaid
sequenceDiagram
 participant UI as Автор
 participant API as API
 participant DB as SQLite
 UI->>API: Принять заявку
 API->>DB: Проверка автора
 API->>DB: batch: условное добавление участника
 Note over DB: Проверка вместимости внутри INSERT
 API->>DB: batch: обновление заявки и аудит
 DB-->>API: COMMIT или ROLLBACK
 API-->>UI: Результат или конфликт
```

Создание проекта + членство владельца + аудит — отдельная транзакция. Решение проверки + уведомление + аудит — транзакция. Не отправляем внешние email внутри транзакций.

## Доступ

UI не является границей безопасности: POST получает пользователя из хэша серверной сессии, проверяет Origin, роль/статус, затем принадлежность объекта. Все SQL-значения передаются параметрами. Единственные динамические имена таблиц в модерации выбираются по фиксированному whitelist. Admin UI не получает столбец password. Публичные карточки не содержат email.

Слой локализации переводит React-текст при рендеринге; значения option, идентификаторы, ввод пользователя и SQL-значения не меняются. Язык хранится в localStorage как интерфейсная настройка. Данные приложения всегда в SQLite/D1.

## Collaboration expansion (November 2026)

The application now has 35 SQLite application tables. Migration `0006_quiet_the_fury.sql` adds conversations, conversation membership, messages, user blocks, project tasks, help requests/responses, reports, publication trash and password reset tokens. Existing records are preserved through additive migrations. Local SQLite and hosted D1 are separate databases; the administrator's full SQL export includes all these tables, but not R2 media bytes.

New services and routes:

- `ChatService`: private conversations, project membership access, messages with idempotent client IDs, unread/read markers, blocking, owner-validated media. The client polls every 8 seconds while visible. Message history pages contain 50 messages; the conversation list shows the latest 100 conversations. This is not end-to-end encryption; database administrators retain privileged access.
- `WorkspaceService`: project tasks, assignees, deadlines and roles. Owners/admins manage tasks; members change the status of tasks assigned to them or unassigned tasks. Optimistic versions reject stale edits with HTTP 409. Removing membership removes access to the project conversation.
- `HelpService`: free, paid-proposal and skill-exchange requests; private responses; selection of one helper; completion/cancellation. A quoted budget is not a payment. For a paid meeting, the chosen helper publishes an offer in knowledge exchange and the requester books it; existing sandbox payment rules apply. Help requests themselves do not grant XP or transfer funds. Search currently considers the latest 500 eligible records and displays up to 100 matches.
- `MatchingService`: transparent scoring, +30 per matching comma-separated skill, +15 for project category interest, +10 for matching availability, maximum 100. Shows up to 24 available projects from the eligible 500; no LLM or probability claim. Users manually choose whether to apply.
- `CalendarService`: participant-only meetings and subscribed published board events; escaped UTF-8 ICS export. Event attendee profiles are private by default and listed only after individual consent. Times use Astana UTC+5. Calendar export is a snapshot, not automatic calendar synchronization.
- `ModerationService`: member reports; only admins review evidence or restore deleted publications. Reports on messages require participation in that conversation. Publication deletion snapshots text, media references, comments, likes and bookmarks; restoration is transactional. Account archival does not restore account access.
- `RecoveryService`: single-use, 30-minute SHA-256 token digests; password change revokes existing sessions. Mail delivery is scheduled using Worker `waitUntil`. Unknown and known emails receive the same HTTP reply; IP/email rate limits apply.
- `AssistantService`: published board material search with source links. Without LLM credentials it explicitly runs in catalog mode. With credentials it calls Responses API using `store:false`, bounded output and timeout. No private messages, emails, passwords or personal database records are included in its prompt. Generated answers are displayed as plain text.

`/api/workspace` is the authenticated, approved-member controller for these services; `/api/account` provides recovery. Admin-only checks are repeated on server operations. State changes require same-origin requests. UI components provide Russian/Kazakh labels and responsive layouts.

External services are optional and currently require configuration: `RESEND_API_KEY` and verified `ORTA_MAIL_FROM` for mail; `OPENAI_API_KEY` and `OPENAI_MODEL` for generation. Secrets must be configured server-side, then deployed. The admin “Жалобы и корзина → Подключения” panel shows configuration booleans, never key values. Provider adapters are tested with mocked responses; passing adapter tests does not prove live provider delivery.

Validation adds integration coverage for unauthorized chat/media access, membership removal, blocking, duplicate sends, stale task edits, private helper responses, one-helper selection, attendance opt-in, calendar isolation, trash restoration, token reuse/expiry/session revocation and catalog/LLM adapter behavior. Laboratory reports and screenshots are intentionally not generated until requested.

## Лабораторная работа №8

Актуальная схема ORTA AIU после добавления трёх Claude-агентов, REST API, аналитики и изолированного окружения: [архитектура и матрица интеграционных рисков Lab 8](./lab8-architecture.md). Здесь приведены потоки данных, возможные отказы, границы интеграционного тестирования и связи с автоматизированными проверками.
