# Участие в разработке Monitra

Спасибо, что хотите помочь проекту. Ниже — как устроена работа с репозиторием.

## Ветки и pull request

- Основная ветка — `main`.
- Делайте форк и отдельную ветку под задачу: `feature/...`, `fix/...`.
- Откройте pull request в `main` с описанием: что меняется и как проверить.
- Коммиты — в стиле [Conventional Commits](https://www.conventionalcommits.org/ru/): `feat`, `fix`, `docs`, `refactor`, `test`, `chore`.

## Локальный запуск

```bash
make env       # .env из шаблона
make up        # весь стек в Docker
make migrate
make seed      # привязать демо-пользователя к Demo Org (необязательно)
```

Или по компонентам — см. раздел «Разработка» в [README](README.md).

## Линтеры

Те же проверки, что в CI:

```bash
make lint
# или по частям:
cd api && ruff check .
cd web && npm run lint
cd workers/scheduler && go vet ./...
cd workers/alerter && go vet ./...
cd ingest && go vet ./...
cd agent && go vet ./...
```

## Тесты

```bash
make test
# или:
cd api && pytest -q
cd web && npx vitest run
cd workers/scheduler && go test ./...
cd workers/alerter && go test ./...
cd ingest && go test ./...
cd agent && go test ./...
```

Pull request принимается, когда линтеры и тесты проходят.

## Миграции

SQL-миграции лежат в `migrations/postgres/` и применяются по порядку номеров. Новую миграцию добавляйте следующим номером; уже опубликованные файлы не редактируйте.

## Ошибки и предложения

Создавайте issue с шагами воспроизведения, ожидаемым и фактическим поведением, версией и способом установки.

Об уязвимостях не пишите в публичные issue — сообщите приватно через [GitHub Security Advisories](https://github.com/Yukov455/monitra/security/advisories/new).
