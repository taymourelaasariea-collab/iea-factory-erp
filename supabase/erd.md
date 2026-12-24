# ERD — Factory ERP

Rendered automatically by GitHub (Mermaid support). For a styled/laid-out diagram, paste `erd.dbml` into [dbdiagram.io](https://dbdiagram.io).

---

## Cardinalities (the shape of the data)

- `departments` **has many** `places` and **employs many** `people` (via `people_departments`)
- `places` **hosts many** `people` (via `people_places`)
- `roles` **is assigned to many** `people`
- **Multi-membership:** a person can be in **multiple departments** and work at **multiple places** at the same time. Each assignment has a `since`/`until` history and an `is_primary` flag (home department / usual place). At most one primary per person per axis at any moment.
- `buses` **carries many** `bus_riders` ← **composed of** `people`
- `people` **writes many** `events`
- `event_codes` **defines many** `events`
- `events` **may cancel** one earlier `events` (self-reference, append-only undo)
- `people` **opens many** `guard_sessions` (guards only). Sessions are auto-closed at shift-end boundaries (07:30 and 19:30 Cairo time) via `close_stale_sessions()` + pg_cron.
- `agency_requirements` is standalone (per-day config, keyed `(date, role)`). See `design-notes.md §3` for the operating model.
- `agency_workers`, `visitor_book`, `vehicle_book` are standalone recognition registries (no FK to events — referenced by `payload` JSONB fields)

---

## Mermaid diagram

```mermaid
erDiagram
  departments ||--o{ places              : "contains"
  departments ||--o{ people_departments  : "has_member"
  people      ||--o{ people_departments  : "belongs_to"
  places      ||--o{ people_places       : "has_worker"
  people      ||--o{ people_places       : "works_at"
  roles       ||--o{ people              : "assigns"

  buses       ||--o{ bus_riders          : "has"
  people      ||--o{ bus_riders          : "rides"

  people      ||--o{ guard_sessions      : "opens"

  event_codes ||--o{ events              : "defines"
  people      ||--o{ events              : "logs"
  events      ||--o| events              : "cancels"

  departments {
    uuid        id            PK
    text        code          UK
    text        name_ar
    timestamptz created_at
  }
  places {
    uuid        id            PK
    text        code          UK
    text        name_ar
    uuid        department_id FK
  }
  roles {
    text        code          PK
    text        name_ar
    int         level
    boolean     can_see_money
  }
  event_codes {
    text        code          PK
    text        category
    text        description_ar
    text        description_en
    text_array  routes_to
  }

  buses {
    uuid        id                  PK
    text        code                UK
    text        name_ar
    text        origin
    shift_kind  shift
    text        driver_name
    numeric     daily_fare_egp      "sensitive"
    enum        roster_status       "complete | pending"
    boolean     is_self_transport
    boolean     is_stay_at_factory
    int         due_offset_min
    int         grace_min
    numeric     fine_egp_per_hour
  }

  people {
    uuid        id                  PK
    text        code                UK
    text        name_ar
    text        job_ar
    person_kind kind
    text        role_code           FK
    shift_kind  shift
    uuid        bus_id              FK
    uuid        supervisor_id       FK
    date        hire_date
    int         annual_leave_days
    date        stopped_at
    text        pin_hash            "hashed"
    text        email               UK
    uuid        auth_user_id        UK
    boolean     is_pending_hr
  }

  people_departments {
    uuid        person_id           FK
    uuid        department_id       FK
    boolean     is_primary          "max 1 current primary per person"
    date        since               PK
    date        until               "null = current"
    text        note_ar
  }

  people_places {
    uuid        person_id           FK
    uuid        place_id            FK
    boolean     is_primary
    date        since               PK
    date        until               "null = current"
    text        note_ar
  }

  bus_riders {
    uuid        bus_id              FK
    uuid        person_id           FK
    date        since               PK
    date        until               "null = current"
  }

  agency_workers {
    uuid        id                  PK
    text        name_ar             UK
    text        role                "إنتاج | نظافة | مخازن"
    date        first_seen
    text        id_photo_url
  }

  visitor_book {
    uuid        id                  PK
    text        name_ar
    text        company
    text        kind
    text        last_host
    date        last_seen
  }

  vehicle_book {
    uuid        id                  PK
    text        plate               UK
    text        company
    text        kind
    text        material
    text_array  drivers
  }

  guard_sessions {
    uuid        id                  PK
    uuid       guard_id             FK
    timestamptz started_at
    timestamptz ended_at
    text        device_fingerprint
    boolean     claimed_device
  }

  agency_requirements {
    date        date                PK
    text        role                PK
    int         required_count
    uuid        set_by              FK
    text        source              "manual | carry_forward | production_plan"
    text        note_ar
  }

  events {
    bigserial   id                  PK
    text        code                FK
    timestamptz at_server
    timestamptz at_device
    uuid        by_person_id        FK
    jsonb       payload
    text        narrative_ar
    bigint      cancels_event_id    FK
    text        device_fingerprint
    timestamptz sent_at_server
  }
```

---

## Reading the diagram

- **`||--o{`** = one-to-many (the `||` side is the "one").
- **`||--o|`** = one-to-zero-or-one (for `events ⇢ events` cancellation).
- **PK** = primary key · **UK** = unique · **FK** = foreign key.
- `text_array` is Postgres `text[]` (used for `routes_to` and `drivers`).

---

## Notes on the design

1. **`events` is the heart.** Everything else is reference data. The `payload` JSONB holds event-specific fields (`person_id`, `bus_id`, `reason`, `lateness_min`, `permit_no`, etc.) indexed via GIN/expression indexes defined in the migration.
2. **Append-only.** No row in `events` is ever updated or deleted. Undo creates a new row with `cancels_event_id` pointing at the original; both rows remain forever.
3. **Agency/visitor/vehicle books are recognition registries, not transactional tables.** Day-to-day arrivals are recorded as `events` (`EVT-AG-ARR`, `EVT-VIS-IN`, `EVT-VEH-IN`), referencing the book by name or plate inside `payload`.
4. **Row-Level Security** is enabled on every table. Access scoping is in the migration (`is_gm_or_hr()`, `can_see_money()`, `current_person_id()` helpers).
5. **`bus_riders` keeps history.** `until = null` = current assignment. Reassignments close the old row (`until = date`) and insert a new one.

---

## Alternative formats

- `erd.dbml` — same schema in [DBML](https://dbml.dbdiagram.io) syntax. Paste into [dbdiagram.io](https://dbdiagram.io) for a laid-out diagram you can style / export / share.
