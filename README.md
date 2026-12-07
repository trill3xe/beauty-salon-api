# Subliminals - веб-приложение и REST API салона красоты

Веб-приложение и REST API для управления услугами, расписанием специалистов и онлайн-записями клиентов салона красоты. Интерфейс работает с тем же API и поддерживает гостевой просмотр, запись клиентов и инструменты администратора с разграничением ролей (`guest`, `USER`, `ADMIN`). Здесь `guest` означает неавторизованного пользователя: в базе данных и JWT-роли используются только `USER` и `ADMIN`.

## Стек технологий

- **Runtime:** Node.js (JavaScript ES Modules)
- **Web-фреймворк:** Express.js
- **ORM:** Prisma ORM
- **База данных:** PostgreSQL (администрирование через pgAdmin 4)
- **Аутентификация и безопасность:** JWT (`jsonwebtoken`), хеширование паролей (`argon2`)
- **Тестирование API:** Supertest и встроенный Node.js test runner
- **Frontend:** HTML, CSS и JavaScript ES Modules; Express раздаёт клиентские файлы из `public/`

---

## ER-диаграмма базы данных

```mermaid
erDiagram
    USERS ||--o{ APPOINTMENTS : creates
    SPECIALISTS ||--o{ APPOINTMENTS : performs
    SERVICES ||--o{ APPOINTMENTS : includes

    USERS {
        int id PK "autoincrement"
        string email UK
        string name
        string phone "nullable"
        string password_hash
        Role role "default USER"
        datetime created_at "default now"
    }

    SPECIALISTS {
        int id PK "autoincrement"
        string full_name
        string specialization
        string bio "nullable"
        string image_url "nullable"
        int work_start_hour "default 9"
        int work_end_hour "default 19"
        boolean is_active "default true"
    }

    SERVICES {
        int id PK "autoincrement"
        string title
        string description "nullable"
        int price
        int duration_minutes
        string category
    }

    APPOINTMENTS {
        int id PK "autoincrement"
        int user_id FK
        int specialist_id FK
        int service_id FK
        datetime appointment_date
        datetime end_time
        AppointmentStatus status "default CONFIRMED"
        string notes "nullable"
        datetime created_at "default now"
    }
```

`Role` содержит значения `USER` и `ADMIN`; `AppointmentStatus` — `PENDING`, `CONFIRMED`, `COMPLETED` и `CANCELLED`. Все поля обязательны, кроме явно отмеченных `nullable`; `email` уникален. Удаление пользователя или специалиста каскадно удаляет его записи; услугу, связанную с записями, удалить нельзя. Диаграмма соответствует моделям и ограничениям в `prisma/schema.prisma`.

---

## Структура проекта

```text
beauty-salon-api/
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
│   ├── utils/             # ApiError и валидация входных данных
│   ├── app.js             # Конфигурация Express-приложения
│   └── server.js          # Точка входа и запуск HTTP-сервера
├── tests/
│   ├── app.test.js        # HTTP-проверки без подключения к БД
│   └── integration.test.js # API-интеграционный сценарий с PostgreSQL
├── public/
│   ├── index.html         # Страница веб-приложения
│   ├── styles.css         # Адаптивный чёрно-белый editorial-дизайн
│   └── app.js             # Интерфейс, аутентификация и запросы к REST API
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
git clone https://github.com/trill3xe/beauty-salon-api.git
cd "beauty-salon-api"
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
npx prisma migrate deploy
npx prisma generate
npx prisma db seed
```

`seed` удаляет существующие записи, услуги, специалистов и пользователей перед заполнением. Запускайте его только на пустой или тестовой базе.

Тестовые учётные записи после выполнения `seed`:
- **Администратор (`ADMIN`):** `admin@salon.com` / `Admin123!`
- **Клиент (`USER`):** `angela@mail.com` / `User123!`

### 5. Запуск сервера
```bash
# Режим разработки (nodemon)
npm run dev

# Обычный запуск
npm start
```
Веб-приложение и REST API будут доступны по адресу `http://localhost:3000`; API использует префикс `/api`.

Запускайте команды из корневой папки проекта `beauty-salon-api`, а затем открывайте `http://localhost:3000`. Не запускайте `public/index.html` через Live Server для полноценной работы: он раздаёт только статические файлы, тогда как каталог и запись загружаются через Express API.

### Веб-интерфейс

Откройте `http://localhost:3000` после запуска сервера. Гостю доступны каталог услуг, список специалистов и расписание свободных слотов. Для создания записи нужно войти или зарегистрироваться. Клиент может просматривать и отменять собственные будущие записи. Для учётной записи с ролью `ADMIN` доступна административная панель: добавление и удаление услуг, добавление специалистов (с фото при создании), включение/отключение специалистов и просмотр записей с контактами клиентов. Вручную менять статус записи администратор не может; статусы подтверждения и завершения обновляются автоматически. Панель вызывает существующие `/api/...` маршруты и не обходит серверную проверку ролей.

---

## Матрица прав доступа

| Маршрут | `guest` | `USER` | `ADMIN` |
| :--- | :---: | :---: | :---: |
| `POST /api/auth/register`, `POST /api/auth/login` | + | + | + |
| `GET /api/users/me`, `PATCH /api/users/me`, `PATCH /api/users/me/email` | - (401) | Только свой профиль | Только свой профиль |
| `GET /api/services`, `GET /api/services/:id` | + | + | + |
| `POST / PATCH / DELETE /api/services` | - (401) | - (403) | + |
| `GET /api/specialists`, `GET /api/specialists/:id` | + | + | + |
| `GET /api/specialists/:id/schedule?date=YYYY-MM-DD` | + | + | + |
| `POST / PATCH / DELETE /api/specialists` | - (401) | - (403) | + |
| `GET /api/appointments` | - (401) | Только свои записи | Все записи (поиск, фильтры, страницы) |
| `GET /api/appointments/:id` | - (401) | Только свою (иначе 403) | Любую |
| `POST /api/appointments` | - (401) | На себя (`req.user.id`) | На себя |
| `PATCH /api/appointments/:id` | - (401) | Отмена своей будущей записи (`CANCELLED`) | Перенос времени, заметки; статус меняется автоматически |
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
- **Ошибки:** `400 Bad Request` (невалидные email, пароль, имя или телефон), `409 Conflict` (email уже занят).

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
      "phone": "+71231231231",
      "role": "ADMIN",
      "createdAt": "2026-11-26T16:30:00.000Z"
    },
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```
- **Ошибки:** `400 Bad Request`, `401 Unauthorized` (неверный email или пароль).

---

### 2. Профиль пользователя (`/api/users/me`)

Все маршруты профиля требуют заголовок `Authorization: Bearer <JWT_TOKEN>`.

#### `GET /api/users/me`
- **Назначение:** получить актуальные данные профиля текущего пользователя.
- **Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "id": 4,
    "email": "client@mail.com",
    "name": "Айдана Бекова",
    "phone": "+77015556677",
    "role": "USER",
    "createdAt": "2026-11-26T17:00:00.000Z"
  }
}
```

#### `PATCH /api/users/me`
- **Назначение:** изменить имя и/или номер телефона текущего пользователя.
- **Request Body:** передайте хотя бы одно поле.
```json
{
  "name": "Айдана Нурланова",
  "phone": "+77015556688"
}
```
- **Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Профиль обновлён",
  "data": {
    "user": {
      "id": 4,
      "email": "client@mail.com",
      "name": "Айдана Нурланова",
      "phone": "+77015556688",
      "role": "USER",
      "createdAt": "2026-11-26T17:00:00.000Z"
    },
    "token": "<обновлённый JWT>"
  }
}
```
Для удаления номера передайте `"phone": null` или `""`. Неизвестные поля отклоняются. Ошибки: `400`, `401`.

#### `PATCH /api/users/me/email`
- **Назначение:** сменить email с подтверждением текущего пароля.
- **Request Body:**
```json
{
  "email": "new-client@mail.com",
  "password": "Password123!"
}
```
- **Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Email обновлён",
  "data": {
    "user": {
      "id": 4,
      "email": "new-client@mail.com",
      "name": "Айдана Нурланова",
      "phone": "+77015556688",
      "role": "USER",
      "createdAt": "2026-11-26T17:00:00.000Z"
    },
    "token": "<обновлённый JWT>"
  }
}
```
Ошибки: `400` (некорректные данные), `401` (текущий пароль неверен), `409` (email занят).

---

### 3. Услуги салона (`/api/services`)

#### `GET /api/services`
- **Назначение:** получение списка услуг (поддерживаются query-параметры `?category=...` и `?specialistId=...`).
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

### 4. Специалисты и расписание (`/api/specialists`)

#### `GET /api/specialists` и `GET /api/specialists/:id`
- **Назначение:** список специалистов (необязательный фильтр `?serviceId=...`) и детальная карточка мастера с активными записями (связанный запрос Prisma `include`/`select`).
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
- **Поля:** `imageUrl` — необязательная ссылка на фото по HTTP/HTTPS; передайте `null` или пустую строку в `PATCH`, чтобы удалить ссылку.
- **Request Body (POST):**
```json
{
  "fullName": "Айдана Бекова",
  "specialization": "Стилист",
  "imageUrl": "https://example.com/images/aidana.jpg",
  "workStartHour": 9,
  "workEndHour": 19
}
```
- **Коды:** `201 Created`, `200 OK`, `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`.

---

### 5. Записи клиентов (`/api/appointments`)

#### `GET /api/appointments`
- **Назначение:** получение записей с данными клиента, специалиста и услуги. Пользователь получает массив только своих записей. Для администратора доступны поиск и фильтры; передача `page` или `limit` включает постраничный ответ (по умолчанию 20 записей, максимум 100). Без `page`/`limit` сохраняется прежний ответ со всем списком.
- **Фильтры администратора:** `search` — поиск по имени, email или телефону клиента; `category` — `all`, `active`, `completed`, `cancelled`; также `specialistId`, `serviceId`, `userId` и `status`.
- **Пример:** `GET /api/appointments?page=1&limit=20&search=Айдана&category=active&specialistId=1`.
- **Ответ с пагинацией:** `{"success":true,"data":{"items":[...],"pagination":{"page":1,"limit":20,"total":47,"pages":3}}}`. В непостраничном ответе `data` остаётся массивом записей.
- **Доступ:** `USER`, `ADMIN`
- **Коды:** `200 OK`, `400 Bad Request`, `401 Unauthorized`.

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
  "appointmentDate": "2026-12-02T11:00:00+05:00",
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
    "appointmentDate": "2026-12-02T06:00:00.000Z",
    "endTime": "2026-12-02T07:00:00.000Z",
    "status": "CONFIRMED",
    "notes": "Просьба не убирать сильно длину",
    "user": {
      "id": 2,
      "name": "Анжела",
      "email": "angela@mail.com",
      "phone": "+71111111111",
      "role": "USER"
    },
    "specialist": {
      "id": 1,
      "fullName": "Molly Santana",
      "specialization": "Топ-стилист / Колорист",
      "workStartHour": 10,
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
- **Назначение:** обновление записи. Владелец (`USER`) может отменить только свою будущую запись (`{ "status": "CANCELLED" }`). Администратор (`ADMIN`) может переносить время и редактировать заметки, но не менять статус. Статусы `PENDING`, `CONFIRMED` и `COMPLETED` обновляются автоматически.
- **Доступ:** владелец (`USER`) или `ADMIN`
- **Request Body:**
```json
{
  "status": "CANCELLED"
}
```
- **Пример для ADMIN:** `{"notes":"Клиент подтвердил детали"}`.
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

### Профиль

- **`GET /api/users/me`** — получить профиль текущего пользователя. Доступ: user/admin. Ответ `200`, данные пользователя. Ошибки: `401`, `404`, `500`.
- **`PATCH /api/users/me`** — изменить переданные поля `name` и/или `phone`. Для удаления номера передайте `null` или пустую строку. Ответ `200`: профиль и обновлённый JWT. Ошибки: `400`, `401`, `404`, `500`.
- **`PATCH /api/users/me/email`** — сменить email. Body: `{"email":"new@mail.com","password":"Password123!"}`. Требуется текущий пароль. Ответ `200`: профиль и обновлённый JWT. Ошибки: `400`, `401`, `409`, `500`.

### Услуги

- **`GET /api/services`** — список услуг; необязательные query-параметры `category` и `specialistId` (фильтр по услуге, которую оказывает мастер). Доступ: guest/user/admin. Body отсутствует. Ответ `200`: `{"success":true,"data":[{"id":1,"title":"Стрижка","description":"Стрижка и укладка","price":12000,"durationMinutes":60,"category":"Волосы"}]}`. Ошибки: `400`, `404`, `500`.
- **`GET /api/services/:id`** — услуга и число связанных записей; `id` — положительный целый ID. Доступ: guest/user/admin. Body отсутствует. Ответ `200`: `{"success":true,"data":{"id":1,"title":"Стрижка","description":"Стрижка и укладка","price":12000,"durationMinutes":60,"category":"Волосы","_count":{"appointments":2}}}`. Ошибки: `400`, `404`, `500`.
- **`POST /api/services`** — создать услугу. Доступ: admin. Body: `{"title":"Стрижка","description":"Стрижка и укладка","price":12000,"durationMinutes":60,"category":"Волосы"}`. Ответ `201`: `{"success":true,"message":"Услуга создана","data":{"id":1,"title":"Стрижка","description":"Стрижка и укладка","price":12000,"durationMinutes":60,"category":"Волосы"}}`. Ошибки: `400`, `401`, `403`, `500`.
- **`PATCH /api/services/:id`** — изменить переданные поля услуги; `id` — положительный целый ID. Доступ: admin. Body, пример: `{"price":12500}`. Ответ `200`: `{"success":true,"message":"Услуга обновлена","data":{"id":1,"title":"Стрижка","price":12500,"durationMinutes":60,"category":"Волосы"}}`. Ошибки: `400`, `401`, `403`, `404`, `500`.
- **`DELETE /api/services/:id`** — удалить услугу; `id` — положительный целый ID. Доступ: admin. Body отсутствует. Ответ `200`: `{"success":true,"message":"Услуга удалена"}`. Ошибки: `400`, `401`, `403`, `404`, `409`, `500`.

### Специалисты

- **`GET /api/specialists`** — список специалистов; необязательный query-параметр `serviceId` фильтрует мастеров по услуге. Доступ: guest/user/admin. Body отсутствует. Ответ `200`: `{"success":true,"data":[{"id":1,"fullName":"Елена Морозова","specialization":"Стилист","workStartHour":9,"workEndHour":19,"isActive":true}]}`. Ошибки: `400`, `404`, `500`.
- **`GET /api/specialists/:id`** — карточка специалиста с активными записями и услугами; `id` — положительный целый ID. Доступ: guest/user/admin. Body отсутствует. Ответ `200`: `{"success":true,"data":{"id":1,"fullName":"Елена Морозова","specialization":"Стилист","appointments":[{"id":1,"appointmentDate":"2026-11-27T05:00:00.000Z","endTime":"2026-11-27T06:00:00.000Z","status":"CONFIRMED","service":{"id":1,"title":"Стрижка","durationMinutes":60}}]}}`. Ошибки: `400`, `404`, `500`.
- **`GET /api/specialists/:id/schedule?date=YYYY-MM-DD`** — рабочие часы и занятые слоты на дату; обязательные параметры: `id`, `date`. Доступ: guest/user/admin. Body отсутствует. Ответ `200`: `{"success":true,"data":{"specialistId":1,"fullName":"Елена Морозова","specialization":"Стилист","workStartHour":9,"workEndHour":19,"isActive":true,"date":"2026-11-27","busySlots":[]}}`. Ошибки: `400`, `404`, `500`.
- **`POST /api/specialists`** — создать специалиста. Доступ: admin. Body: `{"fullName":"Айдана Бекова","specialization":"Стилист","bio":"Опыт работы 5 лет","imageUrl":"https://example.com/images/aidana.jpg","workStartHour":9,"workEndHour":19,"isActive":true}`. `imageUrl` необязателен и принимает только ссылки HTTP/HTTPS. Ответ `201`: `{"success":true,"message":"Специалист добавлен","data":{"id":2,"fullName":"Айдана Бекова","specialization":"Стилист","bio":"Опыт работы 5 лет","imageUrl":"https://example.com/images/aidana.jpg","workStartHour":9,"workEndHour":19,"isActive":true}}`. Ошибки: `400`, `401`, `403`, `500`.
- **`PATCH /api/specialists/:id`** — изменить переданные поля специалиста, в том числе `imageUrl`; `id` — положительный целый ID. Доступ: admin. Body, пример: `{"imageUrl":"https://example.com/images/aidana.jpg"}`; для удаления передайте `{"imageUrl":null}`. Ответ `200`: `{"success":true,"message":"Данные специалиста обновлены","data":{"id":2,"fullName":"Айдана Бекова","specialization":"Стилист","imageUrl":"https://example.com/images/aidana.jpg","workStartHour":9,"workEndHour":19,"isActive":true}}`. Ошибки: `400`, `401`, `403`, `404`, `500`.
- **`DELETE /api/specialists/:id`** — удалить специалиста и связанные записи (каскадное удаление); `id` — положительный целый ID. Доступ: admin. Body отсутствует. Ответ `200`: `{"success":true,"message":"Специалист удалён"}`. Ошибки: `400`, `401`, `403`, `404`, `500`.

### Записи

- **`GET /api/appointments`** — список записей. Фильтры и пагинация администратора описаны выше; пользователь получает только свои записи. Доступ: user/admin. Body отсутствует. Ошибки: `400`, `401`, `500`.
- **`GET /api/appointments/:id`** — получить запись; `id` — положительный целый ID. Доступ: владелец или admin. Body отсутствует. Ответ `200`: `{"success":true,"data":{"id":1,"userId":4,"specialistId":1,"serviceId":1,"status":"CONFIRMED","user":{"id":4,"name":"Айдана Бекова"},"specialist":{"id":1,"fullName":"Елена Морозова"},"service":{"id":1,"title":"Стрижка"}}}`. Ошибки: `400`, `401`, `403`, `404`, `500`.
- **`POST /api/appointments`** — создать запись; `endTime` рассчитывается по длительности услуги, владелец берётся из JWT. Доступ: user/admin. Body: `{"specialistId":1,"serviceId":1,"appointmentDate":"2026-12-02T11:00:00+05:00","notes":"Не убирать длину"}`. Ответ `201`: `{"success":true,"message":"Запись создана","data":{"id":4,"userId":4,"specialistId":1,"serviceId":1,"appointmentDate":"2026-12-02T06:00:00.000Z","endTime":"2026-12-02T07:00:00.000Z","status":"CONFIRMED","notes":"Не убирать длину"}}`. Ошибки: `400`, `401`, `404`, `409`, `500`.
- **`PATCH /api/appointments/:id`** — изменить запись; `id` — положительный целый ID. Владелец может отменить только свою будущую запись; admin может переносить её и редактировать заметки, но не менять статус. Body пользователя: `{"status":"CANCELLED"}`; пример body admin: `{"notes":"Клиент подтвердил детали"}`. Ответ `200`: `{"success":true,"message":"Запись обновлена","data":{"id":4,"userId":4,"specialistId":1,"serviceId":1,"status":"CONFIRMED","notes":"Клиент подтвердил детали"}}`. Ошибки: `400`, `401`, `403`, `404`, `409`, `500`.
- **`DELETE /api/appointments/:id`** — удалить запись; `id` — положительный целый ID. Доступ: владелец или admin. Body отсутствует. Ответ `200`: `{"success":true,"message":"Запись удалена"}`. Ошибки: `400`, `401`, `403`, `404`, `500`.

## Автоматические тесты API

Проект использует Supertest вместе со встроенным `node:test`. Быстрые проверки HTTP-маршрутов, валидации, ошибок и защиты маршрутов запускаются командой:

```bash
npm test
```

Для интеграционного сценария регистрации и входа, проверки ролей, CRUD услуг и записей, владения ресурсом и конфликта расписания нужна отдельная PostgreSQL-база, в имени которой есть `test`. Тесты создают и удаляют собственные данные и не запускают seed. Например, в PowerShell:

```powershell
$env:TEST_DATABASE_URL = "postgresql://postgres:ВАШ_ПАРОЛЬ@localhost:5432/beauty_salon_test?schema=public"
$env:DATABASE_URL = $env:TEST_DATABASE_URL
npx prisma migrate deploy
npm run test:integration
Remove-Item Env:DATABASE_URL
Remove-Item Env:TEST_DATABASE_URL
```

`npm test` пропускает интеграционный сценарий, если `TEST_DATABASE_URL` не задан. `npm run test:integration` завершается ошибкой, если адрес отдельной тестовой базы не указан. Не направляйте тесты на рабочую базу. Для проверки через Postman по-прежнему можно запустить PostgreSQL и API (`npm start`); seed очищает существующие таблицы, поэтому используйте его только на пустой или тестовой базе.

## Ручная проверка API в Postman

Postman дополняет автоматические тесты ручной демонстрацией запросов и ответов. Для тестовых учётных записей заполните учебную базу командой `npx prisma db seed`. **Seed-скрипт очищает существующие записи, услуги, специалистов и пользователей перед заполнением**; не запускайте его на базе с нужными данными.

Создайте Postman environment и задайте переменные:

| Переменная | Начальное значение |
|---|---|
| `baseUrl` | `http://localhost:3000` |
| `userToken` | оставить пустым |
| `adminToken` | оставить пустым |
| `serviceId` | оставить пустым |
| `specialistId` | ID активного специалиста из ответа `GET /api/specialists` |
| `appointmentId` | оставить пустым |

Для защищённого запроса откройте вкладку **Authorization**, выберите **Bearer Token** и укажите `{{userToken}}` или `{{adminToken}}`. Для запросов с телом выберите **Body → raw → JSON**.

### Авторизация и права

1. **Проверить регистрацию**: `POST {{baseUrl}}/api/auth/register`, Body:
   ```json
   {"email":"postman-test-unique@example.com","password":"User123!","name":"Postman Test","phone":"+77005550101"}
   ```
   Перед повторной регистрацией используйте новый уникальный email. Ожидается `201`; регистрация создаёт тестового пользователя в базе.
2. **Проверить вход клиента**: `POST {{baseUrl}}/api/auth/login` с теми же `email` и `password`. Скопируйте `data.token` из ответа в environment-переменную `userToken`. Ожидается `200`.
3. **Получить токен администратора**: `POST {{baseUrl}}/api/auth/login`, Body:
   ```json
   {"email":"admin@salon.com","password":"Admin123!"}
   ```
   Скопируйте `data.token` в `adminToken`. Ожидается `200`.
4. **Проверить guest-доступ**: `GET {{baseUrl}}/api/appointments`, без Authorization. Ожидается `401`.
5. **Проверить недостаточные права**: `POST {{baseUrl}}/api/services`, Bearer Token `{{userToken}}`, Body:
   ```json
   {"title":"Тестовая услуга","price":1000,"durationMinutes":30,"category":"Проверка"}
   ```
   Ожидается `403`. Повторите этот запрос с `{{adminToken}}` для проверки административного доступа: ожидается `201`. Сохраните `data.id` в `serviceId`.

### CRUD услуги и записи

Для услуги выполните запросы с Bearer Token `{{adminToken}}` на изменение и удаление, а для чтения можно использовать токен клиента или не указывать его:

1. `GET {{baseUrl}}/api/services` — список, ожидается `200`.
2. `GET {{baseUrl}}/api/services/{{serviceId}}` — получить услугу по ID, ожидается `200`.
3. `PATCH {{baseUrl}}/api/services/{{serviceId}}`, Body `{"price":1200}` — изменить услугу, ожидается `200`.
4. `DELETE {{baseUrl}}/api/services/{{serviceId}}` — удалить тестовую услугу без связанных записей, ожидается `200`.

Для записи сначала получите ID существующей услуги из `GET {{baseUrl}}/api/services`. Затем проверьте `GET {{baseUrl}}/api/specialists`, запросите расписание активного специалиста: `GET {{baseUrl}}/api/specialists/{{specialistId}}/schedule?date=YYYY-MM-DD`, выберите свободное время в рабочих часах и используйте его в формате ISO 8601 с часовым поясом. Доступ к следующим запросам — Bearer Token `{{userToken}}`:

1. `POST {{baseUrl}}/api/appointments`, Body:
   ```json
   {
     "specialistId": 1,
     "serviceId": 1,
     "appointmentDate": "2026-12-01T15:00:00.000+05:00",
     "notes": "Проверка CRUD"
   }
   ```
   Замените ID и дату на значения из своей базы и расписания. Ожидается `201`; сохраните `data.id` в `appointmentId`.
2. `GET {{baseUrl}}/api/appointments` — список записей клиента. В ответе созданной записи проверьте связанные данные клиента, специалиста и услуги (`include`/`select`); ожидается `200`.
3. `GET {{baseUrl}}/api/appointments/{{appointmentId}}` — получить запись с связанными данными, ожидается `200`.
4. `PATCH {{baseUrl}}/api/appointments/{{appointmentId}}`, Body `{"status":"CANCELLED"}` — владелец отменяет свою запись, ожидается `200`.
5. `DELETE {{baseUrl}}/api/appointments/{{appointmentId}}` — владелец удаляет свою тестовую запись, ожидается `200`.

Для каждого запроса проверяйте HTTP status и JSON-тело ответа во вкладках **Status** и **Body** Postman.