# Backend design

Date: 2026-12-21
Status: draft, not built yet

## What this is

SMU-sim is a map of the SMU campus and the area around it, drawn to look like an
old PS2 game. You fly around, click on a landmark, and get a short info page about
it: when it was founded, what students actually use it for, a couple of jokes,
when to go. Think campus tour guide, not encyclopedia.

The backend gives the map its data. It's meant to stay small, but it should be
built properly: a real database, migrations, tests, and code that's easy to walk
someone through.

## Goals

- Serve the list of spots for the map and the full page for each spot.
- Let visitors rate a spot from 1 to 5 stars, with no sign-up.
- Count how many people have looked at each spot.
- Keep everything I write about the spots in git, so every spot has a history
  and the database can be rebuilt from the repo.
- Be easy to explain: clear layers, a small schema, tests that run against MySQL.

## Not doing (for now)

- Accounts or logins.
- Written reviews or comments. Stars only, so there's nothing to moderate.
- Collecting spots. Maybe later. Nothing here should make it hard to add, but
  it isn't designed in.
- An admin website.
- Uploading photos through the API. Art lives in the frontend repo folder.

## Things that would make this a failure

- Rating feels like filling out a form or requires signing in.
- One person can spam a rating or inflate a visit count with little effort.
- Keeping personal data I don't need, like raw IP addresses.
- The backend becomes the big part of the project and the map stalls.

## Stack

- Python, FastAPI
- SQLAlchemy 2 for talking to the database, Alembic for migrations
- MySQL 8
- Pydantic for request and response shapes (comes with FastAPI)
- pytest for tests
- Hosting: API and MySQL on Railway, frontend on Cloudflare

## Choices I weighed

**Framework: FastAPI over Django.** Django has a free admin site and its own ORM,
which is nice, but this project's API is a handful of endpoints and I'd rather
build and explain each layer myself. I've used FastAPI before and it fits a small
JSON API.

**Database: MySQL.** Every other project I've done uses Postgres, and I want to
work with something different. The data is simple and relational, so MySQL
handles it fine. SQLAlchemy keeps most of the code database-agnostic in case this
changes.

**Who is rating: an anonymous browser ID.** The options were sign-in with
Google or GitHub (trustworthy, but a lot of extra work and most people won't sign
in to rate a bagel shop), no checks at all (gets spammed), or a random ID the
site saves in the browser. I picked the browser ID, with a rate limit by IP
address on top of it.

IP addresses are not used to identify people. Everyone on campus Wi-Fi can share
a few IPs, and phones change IP when they switch networks. The IP is only used
to slow down someone who keeps clearing their browser to rate again.

**Where spot content comes from: a file in the repo.** I write spots in
`backend/data/spots.yaml` and a load command puts them into MySQL. The other
option was typing them straight into the database through an admin endpoint,
but then MySQL is the only copy of everything I've written, and that endpoint
would need its own login. With the file, each new spot is a normal commit on its
own branch, and wiping the database costs nothing. Ratings and visits are created
by visitors, so those only live in MySQL.

## Data model

Seven tables. The first four are content I write (loaded from the file). The last
three are created by visitors.

**categories**

| column | type | notes |
|---|---|---|
| id | int, primary key | |
| slug | varchar(40), unique | "food", "landmark", "athletics" |
| name | varchar(60) | "Food" |

**spots**

| column | type | notes |
|---|---|---|
| id | int, primary key | |
| number | char(3), unique | "006". The public ID used in URLs and the file. |
| name | varchar(100) | "Shug's Bagels" |
| category_id | int, foreign key to categories | |
| address | varchar(200), nullable | |
| tagline | varchar(160) | one-liner under the name |
| description | text | the main write-up |
| founded | smallint, nullable | year |
| best_time | varchar(100), nullable | "Sunday, 11am to 1pm" |
| latitude | decimal(9,6) | |
| longitude | decimal(9,6) | |
| icon | varchar(30) | key for the badge drawing, like "bagel". The frontend owns the drawings. |
| image | varchar(200), nullable | path to the spot's art |
| active | boolean, default true | set to false when a spot is removed from the file, so its ratings aren't lost |

**facts**

| column | type | notes |
|---|---|---|
| id | int, primary key | |
| spot_id | int, foreign key to spots | |
| text | varchar(300) | |
| sort_order | smallint | |

**encounters**

Rare finds, like Timmy the pigeon on the patio at Shug's.

| column | type | notes |
|---|---|---|
| id | int, primary key | |
| spot_id | int, foreign key to spots | |
| slug | varchar(40), unique | "timmy" |
| name | varchar(60) | "Timmy" |
| text | varchar(300) | |
| chance_percent | tinyint | 1 to 100, with a CHECK constraint |

The browser rolls the odds each time a spot's page opens and remembers what the
person has found, by slug. Nothing about finds is stored on the server.

**visitors**

| column | type | notes |
|---|---|---|
| id | char(36), primary key | the UUID from the browser |
| first_seen | datetime | |
| last_seen | datetime | |

**ratings**

| column | type | notes |
|---|---|---|
| spot_id | int, foreign key to spots | |
| visitor_id | char(36), foreign key to visitors | |
| stars | tinyint | 1 to 5, checked in the API and with a CHECK constraint |
| created_at | datetime | |
| updated_at | datetime | |

Primary key is (spot_id, visitor_id), which is what enforces one rating per
visitor per spot. Rating again updates the row.

**visits**

| column | type | notes |
|---|---|---|
| spot_id | int, foreign key to spots | |
| visitor_id | char(36), foreign key to visitors | |
| visit_date | date | |

Primary key is (spot_id, visitor_id, visit_date). A visitor can click a spot as
many times as they want, but counts once per spot per calendar day, so refreshing
the page doesn't inflate anything. The day is a Dallas calendar day
(America/Chicago, so it handles daylight saving): `visit_date` is today's date in
Dallas time, and the count resets at midnight there.

Other timestamps are stored in UTC.

## The spots file

```yaml
categories:
  - slug: food
    name: Food

spots:
  - number: "006"
    name: Shug's Bagels
    category: food
    address: 3020 Mockingbird Ln, Dallas, TX 75205
    tagline: Where long weekends go to recover
    description: >
      A New York-style bagel shop in Park Cities Plaza, right by campus. It's the
      go-to on a Sunday morning after a long weekend, and it gets a second life late
      at night when After Hours opens.
    founded: 2020
    best_time: Right when After Hours opens, before the midnight rush
    latitude: 32.837205
    longitude: -96.779867
    icon: bagel
    facts:
      - Founded by SMU grad Justin Shugrue, a New York native.
      - It opened in June 2020, in the old Lover's Egg Roll space.
      - Past midnight, it gets super busy.
    encounters:
      - slug: timmy
        name: Timmy
        text: An injured pigeon who can't fly and just sits on the patio. A rare sight.
        chance_percent: 5
```

The first real content is the 8 spots already in the map preview (Dallas Hall
through Mockingbird Station). Their positions in the preview are in local metres,
so they need converting back to latitude and longitude. The map's origin is
32.8420, -96.7830.

## Load command

`python -m app.load_spots` (optionally `--file path`)

- Validates the whole file with Pydantic first. If anything is wrong, it prints
  what and where, and changes nothing.
- A spot whose category isn't in the file counts as a validation error.
- Runs in one transaction.
- Matches categories by `slug` and spots by `number`. New ones are inserted,
  existing ones are updated.
- Replaces each spot's facts with what's in the file. Encounters are matched by
  `slug`.
- Spots that are in the database but not in the file get `active = false`.
  It never deletes ratings or visits.
- Prints a summary: added, updated, deactivated.

Running it twice in a row should change nothing the second time.

## API

All responses are JSON. Base path `/api`.

**GET /api/spots**
Everything the map needs to place the badges: number, name, category, icon,
latitude, longitude, average rating, rating count. Active spots only.

**GET /api/spots/{number}**
The full spot page: all of the above plus tagline, description, founded,
address, best_time, image, facts in order, encounters, and visit count. If the request includes a
visitor ID, the response also includes that visitor's own rating so the page can
show it. 404 if the spot doesn't exist or isn't active.

**GET /api/categories**
List of categories, for filtering on the map.

**POST /api/spots/{number}/visit**
Records a visit. The frontend calls it when a spot's page opens. Needs a visitor
ID. Returns 204. Doing it again on the same Dallas calendar day does nothing.

**PUT /api/spots/{number}/rating**
Body: `{"stars": 4}`. Needs a visitor ID. Creates or replaces this visitor's
rating and returns the spot's new average and count.

**GET /api/health**
Returns ok if the API is up and can reach the database. For Railway.

### Visitor ID

The frontend makes a random UUID the first time someone opens the site, keeps it
in localStorage, and sends it on every request as an `X-Visitor-Id` header. The
API checks it's a valid UUID and creates the `visitors` row the first time it sees
one on a write, updating `last_seen` after that. Read endpoints never create
visitor rows. A missing or malformed ID on the two write
endpoints gets a 400.

It's not a password and isn't treated as one. It just ties a rating to a browser.

### Rate limiting

Only the write endpoints are limited, by IP:

- ratings: 300 per hour per IP
- visits: 2,000 per hour per IP

These are high because many students on campus Wi-Fi can share one IP.

Going over returns 429. The counts live in memory in the API process, so no IP
ever gets written to the database or the logs. This works because there's one API
instance. If that changes, the counters move to something shared like Redis.

Requests reach the API through Railway's proxy (and Cloudflare's, if the API
domain is proxied there), so the IP FastAPI sees directly is the proxy's. The
real client IP comes from the header the proxy adds. Which header to read is set
by config, and the app should only read it when running behind that proxy.
Otherwise anyone could fake their IP by sending the header themselves.

### Averages

Average rating and count are calculated with a query (AVG and COUNT on
`ratings`, grouped by spot) each time. With about 40 spots and a small number of
ratings, that's cheap. If it ever gets slow, the plan is to keep running totals
on `spots` and update them when a rating changes. Measure first.

### CORS

Only the frontend's origin is allowed (the Cloudflare domain, plus localhost in
development). Set by config.

## Code layout

```
backend/
  app/
    main.py          app setup, CORS, routers
    config.py        settings from environment variables
    db.py            engine and session
    models.py        SQLAlchemy tables
    schemas.py       Pydantic request and response models
    routes/          spots.py, ratings.py, health.py (HTTP only)
    services/        the logic: queries, upserts, visitor handling
    rate_limit.py
    load_spots.py
  data/
    spots.yaml
  alembic/
  tests/
  pyproject.toml
docker-compose.yml   MySQL 8 for local development
```

Routes handle HTTP and call services. Services hold the logic and talk to the
database. Routes don't write queries.

## Configuration

Environment variables: `DATABASE_URL` (for example
`mysql+pymysql://user:pass@host:3306/smusim`), `ALLOWED_ORIGINS`,
`TRUSTED_PROXY_HEADER`. A `.env.example` lists them. The real `.env` is never
committed.

## Testing

- pytest against a real MySQL, not SQLite, so the tests catch MySQL-specific
  behavior. Locally that's the docker-compose database. In GitHub Actions it's a
  MySQL service container on every push.
- Each test runs in a transaction that gets rolled back.
- Things that must have tests: one rating per visitor per spot (and rating again
  updates it), stars outside 1 to 5 rejected, one visit per visitor per spot per
  day (Dallas time, including just before and after midnight), inactive spots return 404, the load command is idempotent and never
  deletes ratings, rate limit returns 429, bad visitor IDs return 400.

## Build order

1. Project setup, MySQL in docker, models, first Alembic migration.
2. Spots file with the 8 existing spots, and the load command.
3. Read endpoints.
4. Visitor ID, visits and ratings.
5. Rate limiting.
6. GitHub Actions running the tests.
7. Deploy to Railway.
8. Point the map at the API instead of its hardcoded spot list (frontend work,
   separate branch).

Each step gets its own branch.

## Left to whoever builds it

- Exact library versions. The project's venv is Python 3.15, and some packages
  may not have released for it yet. Use 3.13 for the backend if that's the case.
- Which MySQL driver (PyMySQL is the default here).
- Error response format, as long as it's consistent.
- Exact rate-limit numbers; the ones above are a starting point.
- Checking how Railway passes the client IP and whether it offers MySQL as a
  ready-made database (expected, not confirmed).
