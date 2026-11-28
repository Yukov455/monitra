<p align="center">
  <img src="docs/assets/hero.svg" alt="Monitra Community Edition — мониторинг аптайма на ваших серверах" width="100%">
</p>

<p align="center">
  <a href="https://github.com/Yukov455/monitra/actions/workflows/ci.yml"><img src="https://github.com/Yukov455/monitra/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/лицензия-MIT-14b8a6" alt="Лицензия MIT"></a>
  <img src="https://img.shields.io/badge/self--hosted-Docker%20Compose-0f1729" alt="Self-hosted, Docker Compose">
  <img src="https://img.shields.io/badge/Python-FastAPI-0f1729" alt="FastAPI">
  <img src="https://img.shields.io/badge/Go-1.22-0f1729" alt="Go 1.22">
  <img src="https://img.shields.io/badge/React-18-0f1729" alt="React 18">
</p>

<p align="center">
  <b>Monitra</b> — self-hosted мониторинг сайтов, API и серверов.<br>
  Проверки по расписанию, инциденты, алерты в Email и Telegram, публичные страницы статуса и агент для метрик и логов хоста.
</p>

<p align="center">
  <a href="#быстрый-старт">Быстрый старт</a> ·
  <a href="#возможности">Возможности</a> ·
  <a href="#как-это-работает">Как это работает</a> ·
  <a href="#community-и-pro">Community и Pro</a> ·
  <a href="#установка-на-свой-сервер">Установка</a> ·
  <a href="#конфигурация">Конфигурация</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/screenshots/dashboard-dark.png">
  <img src="docs/assets/screenshots/dashboard.png" alt="Обзор Monitra: сводка по проверкам и график отклика за 30 суток">
</picture>

---

## Содержание

- [Быстрый старт](#быстрый-старт)
- [Возможности](#возможности)
- [Как это работает](#как-это-работает)
- [Интерфейс](#интерфейс)
- [Community и Pro](#community-и-pro)
- [Установка на свой сервер](#установка-на-свой-сервер)
- [Первые шаги после установки](#первые-шаги-после-установки)
- [Агент](#агент)
- [Heartbeat-проверки](#heartbeat-проверки)
- [Telegram](#telegram)
- [Конфигурация](#конфигурация)
- [Обновление и резервные копии](#обновление-и-резервные-копии)
- [Разработка](#разработка)
- [Тесты и CI](#тесты-и-ci)
- [Безопасность](#безопасность)
- [Документация](#документация)
- [Участие в разработке](#участие-в-разработке)
- [Лицензия](#лицензия)

---

## Быстрый старт

Посмотреть интерфейс на тестовых данных можно без базы данных и Keycloak:

```bash
git clone https://github.com/Yukov455/monitra.git
cd monitra

make demo        # в Docker: http://localhost:8088/dashboard
# или
make demo-dev    # через Vite: http://localhost:5173/dashboard (нужен Node.js 20)
```

Мониторы, инциденты, стойки и страница `/status/demo` работают на данных из браузера. Остановить Docker-демо: `make demo-down`.

Чтобы поставить Monitra по-настоящему, переходите к разделу [Установка на свой сервер](#установка-на-свой-сервер).

---

## Возможности

### Проверки

| Тип | Что проверяет |
|-----|---------------|
| `http` | Код ответа и время ответа URL |
| `keyword` | Есть ли нужная строка в теле ответа (или её нет) |
| `tcp` / `port` | Открыт ли TCP-порт |
| `ping` | ICMP-доступность хоста |
| `ssl` | Валидность и срок действия TLS-сертификата |
| `dns` | Резолв DNS-записи |
| `heartbeat` | Сервис сам отправляет сигнал в Monitra; тревога, если сигнала нет |
| `agent` | Состояние сервера с установленным агентом Monitra |

### Инциденты и уведомления

- Инцидент открывается и закрывается автоматически по результатам проверок.
- Инцидент можно подтвердить (acknowledge) в кабинете.
- Каналы: Email (SMTP) и Telegram.
- Окна обслуживания: на время работ алерты не отправляются.

### Страницы статуса

- Публичная страница `/status/:slug` для клиентов: аптайм за 30 дней и текущие инциденты.
- JSON API статуса: `/api/v1/public/status-pages/:slug`.

### Серверы и инфраструктура

- Агент на Go: CPU, RAM, диск, Docker, виртуальные машины, Proxmox VE, IPMI-датчики, логи из файлов.
- Офлайн-буфер на диске и шифрование данных агента (AES-GCM), опционально mTLS.
- Поиск по логам агентов в кабинете.
- Серверные стойки: раскладка оборудования по юнитам и подсветка по доступности.

### Команда

- Организации, участники и роли: owner, admin, member, viewer.
- Дела (задачи) по инцидентам, журнал аудита, API-ключи.
- Вход через Keycloak (OIDC, PKCE), поддержка passkeys.

---

## Как это работает

<p align="center">
  <img src="docs/assets/how-it-works.svg" alt="Схема: проверки и агенты передают данные в Monitra, Monitra открывает инцидент и уведомляет дежурного, клиентов и команду" width="100%">
</p>

Все компоненты запускаются одним `docker compose` на вашем сервере:

```mermaid
flowchart LR
  Browser[Браузер] --> Nginx
  Nginx --> Web[Веб-кабинет<br>React]
  Nginx --> Api[API<br>FastAPI]
  Nginx --> Keycloak[Keycloak<br>вход и роли]
  Scheduler[Планировщик<br>Go] --> Postgres
  Scheduler --> Redis
  Redis --> Alerter[Alerter<br>Go]
  Alerter --> Channels[Email и Telegram]
  Agent[Агент на сервере<br>Go] --> Ingest[Ingest<br>Go]
  Ingest --> Postgres
  Api --> Postgres[(PostgreSQL<br>TimescaleDB)]
  Api --> Redis[(Redis)]
```

| Компонент | Что делает |
|-----------|-----------|
| `api/` | REST API на FastAPI: организации, проверки, инциденты, лимиты, авторизация через Keycloak |
| `workers/scheduler/` | Запускает проверки по расписанию, пишет результаты в TimescaleDB, публикует события в Redis |
| `workers/alerter/` | Открывает и закрывает инциденты, отправляет Email и Telegram |
| `ingest/` | Принимает метрики, телеметрию и логи от агентов |
| `agent/` | Агент на сервере: метрики, логи, шифрованный транспорт |
| `web/` | Кабинет на React 18, Vite, Tailwind и Recharts |
| `bot/` | Telegram-бот (ранняя версия) |
| `migrations/` | SQL-миграции PostgreSQL и TimescaleDB |
| `deploy/` | docker-compose, realm Keycloak, nginx, служебные скрипты |

---

## Интерфейс

<table>
  <tr>
    <td width="50%"><img src="docs/assets/screenshots/monitor.png" alt="Карточка монитора: аптайм, время отклика, история проверок"><br><sub><b>Монитор.</b> Аптайм за 24 часа, 7 и 30 дней, график отклика, история проверок.</sub></td>
    <td width="50%"><img src="docs/assets/screenshots/incidents.png" alt="Список инцидентов с длительностью и причиной"><br><sub><b>Инциденты.</b> Начало, длительность и причина каждого сбоя.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/assets/screenshots/status-public.png" alt="Публичная страница статуса с аптаймом сервисов"><br><sub><b>Страница статуса.</b> Публичная ссылка для клиентов.</sub></td>
    <td width="50%"><img src="docs/assets/screenshots/racks.png" alt="Серверные стойки с заполненностью юнитов"><br><sub><b>Стойки.</b> Где стоит сервер и что с ним сейчас.</sub></td>
  </tr>
</table>

Скриншоты сделаны в демо-режиме (`make demo-dev`), все данные тестовые.

---

## Community и Pro

<p align="center">
  <img src="docs/assets/editions.svg" alt="Сравнение Community и Pro" width="100%">
</p>

Этот репозиторий — **Community Edition**: бесплатная self-host версия под лицензией MIT. Любая организация в ней работает с лимитами тарифа Starter. Лимиты проверяются на сервере (`api/app/plan_service.py`), при превышении API отвечает `402` с кодом ошибки.

| Параметр | Community (этот репозиторий) | Pro ([облако monitra.ru](https://monitra.ru)) |
|----------|------------------------------|-----------------------------------------------|
| Мониторы | 25 | 1000 |
| Минимальный интервал проверки | 5 минут | 1 минута |
| Агенты | 1 | 20 |
| Страницы статуса | 1 | 3 |
| Участники команды | 5 | 15 |
| API-ключи | 2 | 10 |
| Стойки | 2 | 10 |
| История логов | 30 дней | 365 дней |
| Экспорт CSV | нет | да |
| Расширенные модули: RCA, прогнозы, автоисправление | нет | да |

Подробнее: [docs/community-edition.md](docs/community-edition.md).

---

## Установка на свой сервер

<p align="center">
  <img src="docs/assets/quickstart.svg" alt="Установка в три шага: скачать и настроить, запустить стек, добавить проверки" width="100%">
</p>

### Требования

- Linux-сервер: от 2 vCPU и 4 ГБ RAM для всего стека.
- Docker 24+ и Docker Compose v2.
- CPU с поддержкой **x86-64-v2** (SSE4.2, POPCNT) — это требование Keycloak 21+. Для старых процессоров (например, Xeon E5405) есть `deploy/docker-compose.legacy.yml`, подробности в [deploy/CPU-COMPAT.md](deploy/CPU-COMPAT.md).
- Свободные порты: `80` (nginx), `8080` (Keycloak напрямую), `1025` и `8025` (Mailhog в режиме разработки).

### 1. Скачать и создать `.env`

```bash
git clone https://github.com/Yukov455/monitra.git
cd monitra
make env          # копирует deploy/env.example в .env
```

Откройте `.env` и замените как минимум эти значения:

| Переменная | Зачем |
|------------|-------|
| `POSTGRES_PASSWORD` | Пароль базы данных |
| `KEYCLOAK_ADMIN_PASSWORD` | Пароль администратора Keycloak |
| `INGEST_AES_KEY` | Ключ шифрования данных агента, 32+ случайных символа |
| `CA_MASTER_KEY` | Ключ внутреннего CA для mTLS агентов |
| `KEYCLOAK_HOSTNAME`, `KEYCLOAK_PUBLIC_URL`, `VITE_KEYCLOAK_URL` | Ваш домен |
| `APP_PUBLIC_URL`, `CORS_ORIGINS` | Публичный адрес Monitra |
| `SMTP_*` | Почта для алертов |
| `TELEGRAM_BOT_TOKEN` | Алерты в Telegram (необязательно) |

Случайные значения удобно генерировать так: `openssl rand -base64 32`.

### 2. Запустить

```bash
make up           # PostgreSQL + TimescaleDB, Redis, Keycloak, API, воркеры, ingest, веб, nginx
make migrate      # миграции базы (при первом запуске выполняются и автоматически)
```

Всё доступно через nginx на порту 80:

| Путь | Сервис |
|------|--------|
| `/` | Веб-кабинет |
| `/api/v1/*` | API |
| `/auth/*` | Keycloak |
| `/status/:slug` | Публичная страница статуса |

Проверка:

```bash
curl -fsS http://localhost/health
# {"status":"ok","edition":"community","upgrade_url":"https://monitra.ru"}
```

### 3. HTTPS

**Вариант A (рекомендуется).** Внешний reverse proxy — Nginx Proxy Manager, Caddy или Traefik — принимает TLS и проксирует запросы на порт `80` Monitra.

**Вариант B.** TLS прямо в nginx Monitra: положите `fullchain.pem` и `privkey.pem` в `deploy/nginx/certs/` и запустите prod-overlay. Он открывает порт 443, переводит Keycloak на отдельную базу и требует `KEYCLOAK_HOSTNAME` в `.env`:

```bash
make prod-up
# то же самое:
docker compose -f deploy/docker-compose.yml -f deploy/docker-compose.prod.yml up -d --build
```

---

## Первые шаги после установки

1. Откройте `http://ваш-сервер/` и зарегистрируйтесь. При первом входе создаётся организация.
2. Для локальной проверки в realm `monitra` есть демо-пользователь `demo@monitra.local` / `demo1234`. После входа выполните `make seed`, чтобы привязать его к демо-организации. **На публичном сервере удалите этого пользователя или смените ему пароль.**
3. Админка Keycloak: `http://ваш-сервер/auth`, логин `admin`, пароль — из `KEYCLOAK_ADMIN_PASSWORD`.
4. Добавьте монитор: **Обзор → Добавить проверку**.
5. Добавьте контакт для алертов: **Контакты для алертов** → Email или Telegram.
6. Создайте страницу статуса и отправьте ссылку клиентам.

В режиме разработки письма не уходят наружу, а попадают в Mailhog: http://localhost:8025.

Чтобы выдать себе права администратора платформы (раздел `/admin`), укажите свой email в `ADMIN_EMAILS` и `VITE_ADMIN_EMAILS`.

---

## Агент

Агент собирает метрики и логи **сервера, на котором он запущен**: CPU, RAM, диск, Docker, виртуальные машины, Proxmox VE, IPMI-датчики и файлы логов. Kubernetes и SNMP пока не поддерживаются.

Установка — по персональной ссылке из кабинета (**Обзор → Добавить проверку → Агент**):

```bash
curl -fsSL https://ваш-сервер/i/INSTALL_KEY | sudo bash
```

Скрипт скачает бинарник под нужную архитектуру (amd64 или arm64), настроит systemd и проверит связь с сервером.

Если есть только токен:

```bash
curl -fsSL https://ваш-сервер/agent/install.sh \
  | sudo MONITRA_AGENT_TOKEN=mag_xxx MONITRA_SERVER_URL=https://ваш-сервер bash
```

Конфигурация и сборка из исходников: [agent/README.md](agent/README.md).

---

## Heartbeat-проверки

Подходят для cron-задач, бэкапов и других фоновых процессов. Создайте монитор типа `heartbeat`, скопируйте токен и вызывайте эндпоинт после каждого успешного запуска:

```bash
curl -fsS -X POST https://ваш-сервер/api/v1/heartbeat/<token>
```

Если сигнала не было дольше интервала проверки, Monitra откроет инцидент.

---

## Telegram

Алерты в Telegram отправляет alerter: задайте `TELEGRAM_BOT_TOKEN` в `.env` и добавьте Telegram-контакт в кабинете.

Отдельный интерактивный бот (`bot/`, профиль `bot` в compose) — ранняя версия. Команды `/start`, `/status`, `/ack <incident_id>` и `/snooze <incident_id> [минуты]` уже есть, но `/status` пока отвечает тестовыми данными.

---

## Конфигурация

Полный список переменных — в [deploy/env.example](deploy/env.example). Основные:

**Адреса и инфраструктура**

| Переменная | По умолчанию | Описание |
|------------|--------------|----------|
| `APP_PUBLIC_URL` | `http://localhost` | Публичный адрес Monitra: ссылки в письмах и команды установки агента |
| `CORS_ORIGINS` | `http://localhost` | Разрешённые origin через запятую |
| `KEYCLOAK_HOSTNAME` | `localhost` | Домен, на котором Keycloak выдаёт токены |
| `KEYCLOAK_PUBLIC_URL` | `http://localhost/auth` | Публичный адрес Keycloak (issuer токенов) |
| `DATABASE_URL` | внутри compose | Подключение API к PostgreSQL |
| `REDIS_URL` | `redis://redis:6379/0` | Redis |
| `ENV` | `development` | `production` включает строгую проверку секретов при старте |
| `ADMIN_EMAILS`, `VITE_ADMIN_EMAILS` | пусто | Email администраторов платформы через запятую |
| `PRO_UPGRADE_URL` | `https://monitra.ru` | Ссылка «Pro в облаке» в разделе «Аккаунт» |

**Алерты**

| Переменная | Описание |
|------------|----------|
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Почта |
| `SMTP_SSL` / `SMTP_STARTTLS` | Порт 465 с SSL или 587 со STARTTLS |
| `TELEGRAM_BOT_TOKEN` | Telegram-алерты и бот |

**Секреты**

| Переменная | Описание |
|------------|----------|
| `INGEST_AES_KEY` | Шифрование данных агента; в `production` обязателен |
| `CA_MASTER_KEY` | Внутренний CA для mTLS агентов |
| `KEYCLOAK_API_CLIENT_SECRET` | Секрет клиента `monitra-api`. Перед `ENV=production` сгенерируйте новый в админке Keycloak и пропишите сюда |

**Необязательно**

| Переменная | Описание |
|------------|----------|
| `SENTRY_DSN`, `VITE_SENTRY_DSN` | Отправка ошибок в Sentry или GlitchTip |
| `VITE_POSTHOG_KEY` | Продуктовая аналитика PostHog; без ключа ничего не отправляется |

После изменения любых `VITE_*` пересоберите веб: `docker compose -f deploy/docker-compose.yml up -d --build web`.

---

## Обновление и резервные копии

Обновление:

```bash
git pull
make up
make migrate
```

Резервная копия базы:

```bash
docker compose -f deploy/docker-compose.yml exec postgres \
  pg_dump -U monitra monitra | gzip > monitra-$(date +%F).sql.gz
```

Для регулярных копий и проверки восстановления есть `deploy/scripts/backup-postgres.sh` и `deploy/scripts/restore-postgres-drill.sh`.

Отдельно сохраните `.env`: без `INGEST_AES_KEY` и `CA_MASTER_KEY` агенты не смогут переподключиться.

> `make down` удаляет volumes вместе с данными. Чтобы просто остановить стек, используйте `docker compose -f deploy/docker-compose.yml stop`.

---

## Разработка

Без полного compose:

```bash
# API
cd api
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000     # Swagger: http://localhost:8000/api/docs

# Веб
cd web && npm install && npm run dev          # http://localhost:5173

# Воркеры
cd workers/scheduler && go run .
cd workers/alerter && go run .
```

Для веба укажите `VITE_KEYCLOAK_URL=http://localhost/auth` в `web/.env.local`, если Keycloak доступен через nginx, или `http://localhost:8080/auth` при прямом обращении.

Где что лежит в коде:

| Что | Где |
|-----|-----|
| Подключение роутеров | `api/app/main.py` |
| Настройки API | `api/app/config.py` |
| Тарифы и лимиты | `api/app/plans.py`, `api/app/plan_service.py` |
| Типы проверок | `api/app/models.py` (`CheckType`), `workers/scheduler/executor*.go` |
| Маршруты кабинета | `web/src/App.tsx` |
| Тексты интерфейса | `web/src/lib/i18n/ru.ts` |

### Команды Makefile

| Команда | Описание |
|---------|----------|
| `make demo` / `make demo-dev` | Демо-интерфейс без бэкенда |
| `make env` | Создать `.env` из шаблона |
| `make up` | Собрать и запустить стек |
| `make migrate` | Применить миграции |
| `make seed` | Привязать демо-пользователя к демо-организации |
| `make logs` | Логи всех сервисов |
| `make down` | Остановить стек и **удалить volumes** |
| `make lint` | Ruff, ESLint, go vet |
| `make test` | pytest, vitest, go test |
| `make prod-up` | Prod-overlay: TLS в nginx, отдельная база Keycloak |

---

## Тесты и CI

```bash
make lint
make test

# По частям
cd api && pytest -q
cd web && npx vitest run
cd workers/scheduler && go test ./...
```

GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) на каждый push в `main` и каждый pull request запускает:

- ruff и pytest для API;
- ESLint, проверку TypeScript и vitest для веба;
- `go vet` и `go test` для агента, ingest, scheduler и alerter.

---

## Безопасность

- Перед публикацией в интернет смените все пароли и ключи из `.env`.
- Задайте `ENV=production`: API не запустится с dev-ключом шифрования.
- Удалите демо-пользователя `demo@monitra.local` в Keycloak.
- В `production` Swagger и OpenAPI отключены.
- Prod-конфиг nginx ограничивает частоту запросов к `/api/` и `/auth/`.

Об уязвимостях сообщайте приватно через [GitHub Security Advisories](https://github.com/Yukov455/monitra/security/advisories/new), а не в публичных issue.

---

## Документация

| Тема | Файл |
|------|------|
| Community Edition и лимиты | [docs/community-edition.md](docs/community-edition.md) |
| Агент, логи, сквозная проверка | [docs/agent-logs-e2e.md](docs/agent-logs-e2e.md) |
| Стойки: только наблюдение | [docs/dcim-observe-only.md](docs/dcim-observe-only.md) |
| Импорт инвентаря (NetBox, DCImanager) | [docs/inventory-import-readonly.md](docs/inventory-import-readonly.md) |
| Keycloak: audience для API | [docs/runbooks/keycloak-audience.md](docs/runbooks/keycloak-audience.md) |
| Совместимость со старыми CPU | [deploy/CPU-COMPAT.md](deploy/CPU-COMPAT.md) |
| Нагрузочные тесты k6 | [deploy/k6/README.md](deploy/k6/README.md) |
| Архитектурные решения | [docs/adr/](docs/adr/) |

---

## Участие в разработке

Pull request приветствуются: форк → ветка `feature/...` → PR в `main`. Коммиты пишите в стиле Conventional Commits (`feat`, `fix`, `docs`…); линтеры и тесты должны проходить. Подробности — в [CONTRIBUTING.md](CONTRIBUTING.md).

---

## Лицензия

Код распространяется под лицензией [MIT](LICENSE): его можно использовать, изменять и распространять, в том числе в коммерческих проектах, с сохранением уведомления об авторских правах.
