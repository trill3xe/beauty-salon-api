# REST API для системы управления салоном красоты

Серверное приложение (REST API) для автоматизации работы салона красоты: управление каталогом услуг, графиком специалистов и онлайн-записями клиентов с разграничением прав доступа (`guest`, `USER`, `ADMIN`). Здесь `guest` означает неавторизованного пользователя: в базе данных и JWT-роли используются только `USER` и `ADMIN`.

## Стек технологий

- **Runtime:** Node.js (JavaScript ES Modules)
- **Web-фреймворк:** Express.js
- **ORM:** Prisma ORM
- **База данных:** PostgreSQL (администрирование через pgAdmin 4)
- **Аутентификация и безопасность:** JWT (`jsonwebtoken`), хеширование паролей (`argon2`)

---

## ER-диаграмма базы данных

```mermaid
erDiagram
    USERS ||--o{ APPOINTMENTS : creates
    SPECIALISTS ||--o{ APPOINTMENTS : performs
    SERVICES ||--o{ APPOINTMENTS : includes

    USERS {
        int id PK
        string email UK
        string name
        string phone
        string password_hash
        string role
        datetime created_at
    }

    SPECIALISTS {
        int id PK
        string full_name
        string specialization
        string bio
        int work_start_hour
        int work_end_hour
        boolean is_active
    }

    SERVICES {
        int id PK
        string title
        string description
        int price
        int duration_minutes
        string category
    }

    APPOINTMENTS {
        int id PK
        int user_id FK
        int specialist_id FK
        int service_id FK
        datetime appointment_date
        datetime end_time
        string status
        string notes
        datetime created_at
    }
```

---

## Структура проекта

```text
beauty salon api/
├── prisma/
│   ├── migrations/        # SQL-миграции Prisma
│   ├── schema.prisma      # Схема моделей и связей БД
│   └── seed.js            # Тестовые данные (админ, клиенты, мастера, услуги, записи)
├── src/
│   ├── config/
│   │   └── db.js          # Инициализация PrismaClient
│   ├── controllers/       # *Controller.js: обработка HTTP-запросов и ответов
│   ├── middleware/        # Проверка JWT, ролей и централизованный errorHandler
│   ├── routes/            # *Routes.js: маршруты Express (/api/auth, /api/services, ...)
│   ├── services/          # *Service.js: бизнес-логика и запросы в БД через Prisma
│   ├── utils/             # Класс ApiError
│   ├── app.js             # Конфигурация Express-приложения
│   └── server.js          # Точка входа и запуск HTTP-сервера
├── .env.example           # Шаблон переменных окружения
├── .gitignore             # Исключения Git (node_modules, .env)
└── package.json
```

---

## Установка и запуск с нуля

### 1. Требования
- Установленный **Node.js** (v18+)
- Установленный **PostgreSQL** и **pgAdmin 4**

### 2. Подготовка базы данных в pgAdmin 4
1. Откройте **pgAdmin 4** и подключитесь к серверу PostgreSQL.
2. Создайте новую пустую базу данных с именем `beauty_salon_db`.

### 3. Установка зависимостей и настройка `.env`
```bash
git clone <URL_ВАШЕГО_РЕПОЗИТОРИЯ>
cd "beauty salon api"
npm install
```

Создайте файл `.env` на основе `.env.example`:
```env
PORT=3000
DATABASE_URL="postgresql://postgres:ВАШ_ПАРОЛЬ@localhost:5432/beauty_salon_db?schema=public"
JWT_SECRET="replace_with_a_long_random_secret_key"
JWT_EXPIRES_IN="24h"
```

### 4. Миграции и заполнение тестовыми данными
```bash
npx prisma migrate dev --name init
npx prisma db seed
```

Тестовые учётные записи после выполнения `seed`:
- **Администратор (`ADMIN`):** `admin@salon.com` / `Admin123!`
- **Клиент (`USER`):** `alina@mail.com` / `User123!`

### 5. Запуск сервера
```bash
# Режим разработки (nodemon)
npm run dev

# Обычный запуск
npm start
```
Сервер будет доступен по адресу `http://localhost:3000`.

---

## Матрица прав доступа

| Маршрут | `guest` | `USER` | `ADMIN` |
| :--- | :---: | :---: | :---: |
| `POST /api/auth/register`, `POST /api/auth/login` | + | + | + |
| `GET /api/services`, `GET /api/services/:id` | + | + | + |
| `POST / PATCH / DELETE /api/services` | - (401) | - (403) | + |
| `GET /api/specialists`, `GET /api/specialists/:id` | + | + | + |
| `GET /api/specialists/:id/schedule?date=YYYY-MM-DD` | + | + | + |
| `POST / PATCH / DELETE /api/specialists` | - (401) | - (403) | + |
| `GET /api/appointments` | - (401) | Только свои | Все записи |
| `GET /api/appointments/:id` | - (401) | Только свою (иначе 403) | Любую |
| `POST /api/appointments` | - (401) | На себя (`req.user.id`) | На себя |
| `PATCH /api/appointments/:id` | - (401) | Отмена своей (`CANCELLED`) | Статус, время, заметки |
| `DELETE /api/appointments/:id` | - (401) | Только свою | Любую |

---

## Документация API

Для защищённых маршрутов передаётся заголовок:
`Authorization: Bearer <JWT_TOKEN>`

### 1. Аутентификация (`/api/auth`)

#### `POST /api/auth/register`
- **Назначение:** регистрация нового пользователя (роль всегда назначается `USER`).
- **Доступ:** `guest`
- **Request Body:**
```json
{
  "email": "client@mail.com",
  "password": "Password123!",
  "name": "Айдана Бекова",
  "phone": "+77015556677"
}
```
- **Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Регистрация прошла успешно",
  "data": {
    "user": {
      "id": 4,
      "email": "client@mail.com",
      "name": "Айдана Бекова",
      "phone": "+77015556677",
      "role": "USER",
      "createdAt": "2026-11-26T17:00:00.000Z"
    },
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```
- **Ошибки:** `400 Bad Request` (невалидный email/пароль), `409 Conflict` (email уже занят).

#### `POST /api/auth/login`
- **Назначение:** вход в систему и получение JWT-токена.
- **Доступ:** `guest`
- **Request Body:**
```json
{
  "email": "admin@salon.com",
  "password": "Admin123!"
}
```
- **Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Вход выполнен успешно",
  "data": {
    "user": {
      "id": 1,
      "email": "admin@salon.com",
      "name": "Администратор Салона",
      "phone": "+77001112233",
      "role": "ADMIN",
      "createdAt": "2026-11-26T16:30:00.000Z"
    },
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```
- **Ошибки:** `400 Bad Request`, `401 Unauthorized` (неверный email или пароль).

---

### 2. Услуги салона (`/api/services`)

#### `GET /api/services`
- **Назначение:** получение списка услуг (поддерживается query-параметр `?category=...`).
- **Доступ:** `guest`, `USER`, `ADMIN`
- **Response (`200 OK`):**
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "title": "Женская модельная стрижка + укладка",
      "description": "Мытьё головы, стрижка по форме лица и салонная укладка.",
      "price": 12000,
      "durationMinutes": 60,
      "category": "Парикмахерский зал"
    }
  ]
}
```

#### `GET /api/services/:id`
- **Назначение:** получение информации об услуге по ID.
- **Доступ:** `guest`, `USER`, `ADMIN`
- **Ошибки:** `400 Bad Request`, `404 Not Found`.

#### `POST /api/services`
- **Назначение:** добавление новой услуги.
- **Доступ:** `ADMIN` (`Authorization: Bearer <ADMIN_TOKEN>`)
- **Request Body:**
```json
{
  "title": "Ламинирование ресниц",
  "description": "Уход и придание изгиба натуральным ресницам.",
  "price": 11000,
  "durationMinutes": 60,
  "category": "Брови и ресницы"
}
```
- **Response (`201 Created`):** возвращает созданный объект услуги.
- **Ошибки:** `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`.

#### `PATCH /api/services/:id` и `DELETE /api/services/:id`
- **Назначение:** обновление или удаление услуги.
- **Доступ:** `ADMIN`
- **Коды:** `200 OK`, `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, `409 Conflict` (при попытке удалить услугу, на которую есть записи).

---

### 3. Специалисты и расписание (`/api/specialists`)

#### `GET /api/specialists` и `GET /api/specialists/:id`
- **Назначение:** список специалистов и детальная карточка мастера с активными записями (связанный запрос Prisma `include`/`select`).
- **Доступ:** `guest`, `USER`, `ADMIN`
- **Коды:** `200 OK`, `400 Bad Request`, `404 Not Found`.

#### `GET /api/specialists/:id/schedule?date=YYYY-MM-DD`
- **Назначение:** получение рабочих часов мастера и занятых временных слотов на выбранную дату.
- **Доступ:** `guest`, `USER`, `ADMIN`
- **Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "specialistId": 1,
    "fullName": "Елена Морозова",
    "specialization": "Топ-стилист / Колорист",
    "workStartHour": 9,
    "workEndHour": 19,
    "isActive": true,
    "date": "2026-11-27",
    "busySlots": [
      {
        "id": 1,
        "appointmentDate": "2026-11-27T05:00:00.000Z",
        "endTime": "2026-11-27T06:00:00.000Z",
        "status": "CONFIRMED"
      }
    ]
  }
}
```
- **Ошибки:** `400 Bad Request` (неверный формат даты), `404 Not Found`.

#### `POST /api/specialists`, `PATCH /api/specialists/:id`, `DELETE /api/specialists/:id`
- **Назначение:** добавление, изменение и удаление специалиста.
- **Доступ:** `ADMIN`
- **Коды:** `201 Created`, `200 OK`, `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`.

---

### 4. Записи клиентов (`/api/appointments`)

#### `GET /api/appointments`
- **Назначение:** получение списка записей с подтягиванием клиента, специалиста и услуги (`include`/`select`). Клиент (`USER`) получает только свои записи, администратор (`ADMIN`) — все записи салона (поддерживаются фильтры `?status=...&specialistId=...&userId=...`).
- **Доступ:** `USER`, `ADMIN`
- **Коды:** `200 OK`, `401 Unauthorized`.

#### `GET /api/appointments/:id`
- **Назначение:** получение конкретной записи по ID.
- **Доступ:** владелец записи (`USER`) или `ADMIN`
- **Ошибки:** `401 Unauthorized`, `403 Forbidden` (попытка открыть чужую запись), `404 Not Found`.

#### `POST /api/appointments`
- **Назначение:** создание новой записи клиента (`userId` берётся строго из JWT-токена; `endTime` рассчитывается автоматически исходя из длительности услуги; проверяются рабочие часы мастера и пересечение с другими активными записями).
- **Доступ:** `USER`, `ADMIN`
- **Request Body:**
```json
{
  "specialistId": 1,
  "serviceId": 1,
  "appointmentDate": "2026-11-28T11:00:00.000Z",
  "notes": "Просьба не убирать сильно длину"
}
```
- **Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Запись создана",
  "data": {
    "id": 4,
    "userId": 2,
    "specialistId": 1,
    "serviceId": 1,
    "appointmentDate": "2026-11-28T11:00:00.000Z",
    "endTime": "2026-11-28T12:00:00.000Z",
    "status": "PENDING",
    "notes": "Просьба не убирать сильно длину",
    "user": {
      "id": 2,
      "name": "Алина Серикова",
      "email": "alina@mail.com",
      "phone": "+77012223344",
      "role": "USER"
    },
    "specialist": {
      "id": 1,
      "fullName": "Елена Морозова",
      "specialization": "Топ-стилист / Колорист",
      "workStartHour": 9,
      "workEndHour": 19
    },
    "service": {
      "id": 1,
      "title": "Женская модельная стрижка + укладка",
      "price": 12000,
      "durationMinutes": 60,
      "category": "Парикмахерский зал"
    }
  }
}
```
- **Ошибки:** `400 Bad Request` (невалидные данные или время вне графика работы мастера), `401 Unauthorized`, `404 Not Found`, `409 Conflict` (слот времени уже занят).

#### `PATCH /api/appointments/:id`
- **Назначение:** обновление записи. Обычный пользователь (`USER`) может только отменить свою запись (`{ "status": "CANCELLED" }`). Администратор (`ADMIN`) может изменять статус (`PENDING`, `CONFIRMED`, `COMPLETED`, `CANCELLED`), переносить время и редактировать заметки.
- **Доступ:** владелец (`USER`) или `ADMIN`
- **Request Body:**
```json
{
  "status": "CONFIRMED"
}
```
- **Коды:** `200 OK`, `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, `409 Conflict`.

#### `DELETE /api/appointments/:id`
- **Назначение:** удаление записи.
- **Доступ:** владелец (`USER`) или `ADMIN`
- **Коды:** `200 OK`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`.

---

## Полный справочник endpoint

Все ответы API имеют формат JSON. Для `POST` и `PATCH` передавайте `Content-Type: application/json`; для защищённых маршрутов также передавайте `Authorization: Bearer <JWT_TOKEN>`. Ошибки возвращаются в формате `{"success":false,"message":"...","errors":{}}` (поле `errors` может отсутствовать).

### Служебный маршрут

- **`GET /api/health`** — проверка доступности API. Доступ: guest/user/admin. Body отсутствует. Ответ `200`: `{"success":true,"message":"Beauty Salon API is running"}`.

### Auth

- **`POST /api/auth/register`** — публичная регистрация. Body: `{"email":"client@mail.com","password":"Password123!","name":"Айдана Бекова","phone":"+77015556677"}`. Ответ `201`: `{"success":true,"message":"Регистрация прошла успешно","data":{"user":{"id":4,"email":"client@mail.com","name":"Айдана Бекова","phone":"+77015556677","role":"USER","createdAt":"2026-11-26T17:00:00.000Z"},"token":"<JWT>"}}`. Ошибки: `400`, `409`, `500`.
- **`POST /api/auth/login`** — публичный вход. Body: `{"email":"client@mail.com","password":"Password123!"}`. Ответ `200`: `{"success":true,"message":"Вход выполнен успешно","data":{"user":{"id":4,"email":"client@mail.com","name":"Айдана Бекова","phone":"+77015556677","role":"USER","createdAt":"2026-11-26T17:00:00.000Z"},"token":"<JWT>"}}`. Ошибки: `400`, `401`, `500`.

### Услуги

- **`GET /api/services`** — список услуг; необязательный query-параметр `category`. Доступ: guest/user/admin. Body отсутствует. Ответ `200`: `{"success":true,"data":[{"id":1,"title":"Стрижка","description":"Стрижка и укладка","price":12000,"durationMinutes":60,"category":"Волосы"}]}`. Ошибка: `400`, `500`.
- **`GET /api/services/:id`** — услуга и число связанных записей; `id` — положительный целый ID. Доступ: guest/user/admin. Body отсутствует. Ответ `200`: `{"success":true,"data":{"id":1,"title":"Стрижка","description":"Стрижка и укладка","price":12000,"durationMinutes":60,"category":"Волосы","_count":{"appointments":2}}}`. Ошибки: `400`, `404`, `500`.
- **`POST /api/services`** — создать услугу. Доступ: admin. Body: `{"title":"Стрижка","description":"Стрижка и укладка","price":12000,"durationMinutes":60,"category":"Волосы"}`. Ответ `201`: `{"success":true,"message":"Услуга создана","data":{"id":1,"title":"Стрижка","description":"Стрижка и укладка","price":12000,"durationMinutes":60,"category":"Волосы"}}`. Ошибки: `400`, `401`, `403`, `500`.
- **`PATCH /api/services/:id`** — изменить переданные поля услуги; `id` — положительный целый ID. Доступ: admin. Body, пример: `{"price":12500}`. Ответ `200`: `{"success":true,"message":"Услуга обновлена","data":{"id":1,"title":"Стрижка","price":12500,"durationMinutes":60,"category":"Волосы"}}`. Ошибки: `400`, `401`, `403`, `404`, `500`.
- **`DELETE /api/services/:id`** — удалить услугу; `id` — положительный целый ID. Доступ: admin. Body отсутствует. Ответ `200`: `{"success":true,"message":"Услуга удалена"}`. Ошибки: `400`, `401`, `403`, `404`, `409`, `500`.

### Специалисты

- **`GET /api/specialists`** — список специалистов. Доступ: guest/user/admin. Body отсутствует. Ответ `200`: `{"success":true,"data":[{"id":1,"fullName":"Елена Морозова","specialization":"Стилист","workStartHour":9,"workEndHour":19,"isActive":true}]}`. Ошибка: `500`.
- **`GET /api/specialists/:id`** — карточка специалиста с активными записями и услугами; `id` — положительный целый ID. Доступ: guest/user/admin. Body отсутствует. Ответ `200`: `{"success":true,"data":{"id":1,"fullName":"Елена Морозова","specialization":"Стилист","appointments":[{"id":1,"appointmentDate":"2026-11-27T05:00:00.000Z","endTime":"2026-11-27T06:00:00.000Z","status":"CONFIRMED","service":{"id":1,"title":"Стрижка","durationMinutes":60}}]}}`. Ошибки: `400`, `404`, `500`.
- **`GET /api/specialists/:id/schedule?date=YYYY-MM-DD`** — рабочие часы и занятые слоты на дату; обязательные параметры: `id`, `date`. Доступ: guest/user/admin. Body отсутствует. Ответ `200`: `{"success":true,"data":{"specialistId":1,"fullName":"Елена Морозова","specialization":"Стилист","workStartHour":9,"workEndHour":19,"isActive":true,"date":"2026-11-27","busySlots":[]}}`. Ошибки: `400`, `404`, `500`.
- **`POST /api/specialists`** — создать специалиста. Доступ: admin. Body: `{"fullName":"Айдана Бекова","specialization":"Стилист","bio":"Опыт работы 5 лет","workStartHour":9,"workEndHour":19,"isActive":true}`. Ответ `201`: `{"success":true,"message":"Специалист добавлен","data":{"id":2,"fullName":"Айдана Бекова","specialization":"Стилист","bio":"Опыт работы 5 лет","workStartHour":9,"workEndHour":19,"isActive":true}}`. Ошибки: `400`, `401`, `403`, `500`.
- **`PATCH /api/specialists/:id`** — изменить переданные поля специалиста; `id` — положительный целый ID. Доступ: admin. Body, пример: `{"isActive":false}`. Ответ `200`: `{"success":true,"message":"Данные специалиста обновлены","data":{"id":2,"fullName":"Айдана Бекова","specialization":"Стилист","isActive":false}}`. Ошибки: `400`, `401`, `403`, `404`, `500`.
- **`DELETE /api/specialists/:id`** — удалить специалиста и связанные записи (каскадное удаление); `id` — положительный целый ID. Доступ: admin. Body отсутствует. Ответ `200`: `{"success":true,"message":"Специалист удалён"}`. Ошибки: `400`, `401`, `403`, `404`, `500`.

### Записи

- **`GET /api/appointments`** — список записей с клиентом, специалистом и услугой; query-параметры: `status`, `specialistId`, `userId` (фильтр `userId` действует только для admin). Доступ: user/admin. Body отсутствует. Ответ `200`: `{"success":true,"data":[{"id":1,"userId":4,"specialistId":1,"serviceId":1,"appointmentDate":"2026-11-27T05:00:00.000Z","endTime":"2026-11-27T06:00:00.000Z","status":"CONFIRMED","user":{"id":4,"name":"Айдана Бекова","email":"client@mail.com","phone":null,"role":"USER"},"specialist":{"id":1,"fullName":"Елена Морозова"},"service":{"id":1,"title":"Стрижка","price":12000,"durationMinutes":60,"category":"Волосы"}}]}`. Ошибки: `400`, `401`, `500`.
- **`GET /api/appointments/:id`** — получить запись; `id` — положительный целый ID. Доступ: владелец или admin. Body отсутствует. Ответ `200`: `{"success":true,"data":{"id":1,"userId":4,"specialistId":1,"serviceId":1,"status":"CONFIRMED","user":{"id":4,"name":"Айдана Бекова"},"specialist":{"id":1,"fullName":"Елена Морозова"},"service":{"id":1,"title":"Стрижка"}}}`. Ошибки: `400`, `401`, `403`, `404`, `500`.
- **`POST /api/appointments`** — создать запись; `endTime` рассчитывается по длительности услуги, владелец берётся из JWT. Доступ: user/admin. Body: `{"specialistId":1,"serviceId":1,"appointmentDate":"2026-11-28T11:00:00.000Z","notes":"Не убирать длину"}`. Ответ `201`: `{"success":true,"message":"Запись создана","data":{"id":4,"userId":4,"specialistId":1,"serviceId":1,"appointmentDate":"2026-11-28T11:00:00.000Z","endTime":"2026-11-28T12:00:00.000Z","status":"PENDING","notes":"Не убирать длину"}}`. Ошибки: `400`, `401`, `404`, `409`, `500`.
- **`PATCH /api/appointments/:id`** — изменить запись; `id` — положительный целый ID. Владелец может только отменить её; admin может менять статус, время и заметку. Body пользователя: `{"status":"CANCELLED"}`; body admin, пример: `{"status":"CONFIRMED","notes":"Подтверждено"}`. Ответ `200`: `{"success":true,"message":"Запись обновлена","data":{"id":4,"userId":4,"specialistId":1,"serviceId":1,"status":"CONFIRMED","notes":"Подтверждено"}}`. Ошибки: `400`, `401`, `403`, `404`, `409`, `500`.
- **`DELETE /api/appointments/:id`** — удалить запись; `id` — положительный целый ID. Доступ: владелец или admin. Body отсутствует. Ответ `200`: `{"success":true,"message":"Запись удалена"}`. Ошибки: `400`, `401`, `403`, `404`, `500`.

## Примеры тестирования (`curl`)

Запустить автоматические тесты в Node.js 18+ можно командой:

```bash
npm test
```

Тесты проверяют валидацию типов, запрет подмены владельца записи и роли при регистрации, некорректные фильтры/даты и JSON-ответ для некорректного тела запроса. Для проверки API с подключённой PostgreSQL используйте curl-примеры ниже.

```bash
# 1. Запрос без токена (ожидается 401 Unauthorized)
curl -i http://localhost:3000/api/appointments

# 2. Вход под клиентом и получение JWT
curl -s -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"alina@mail.com","password":"User123!"}'

# 3. Вход под администратором и получение JWT
curl -s -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@salon.com","password":"Admin123!"}'

# 4. Создание услуги от имени администратора (ожидается 201 Created)
curl -i -X POST http://localhost:3000/api/services \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <ADMIN_TOKEN>" \
  -d '{"title":"Укладка локоны","price":8000,"durationMinutes":45,"category":"Парикмахерский зал"}'

# 5. Попытка создать услугу от имени клиента (ожидается 403 Forbidden)
curl -i -X POST http://localhost:3000/api/services \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <USER_TOKEN>" \
  -d '{"title":"Укладка локоны","price":8000,"durationMinutes":45,"category":"Парикмахерский зал"}'
```