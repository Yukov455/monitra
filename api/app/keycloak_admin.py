import httpx
from fastapi import HTTPException, status

from app.config import settings


async def _admin_token() -> str:
    url = f"{settings.keycloak_url}/realms/master/protocol/openid-connect/token"
    async with httpx.AsyncClient(timeout=15) as client:
        resp = await client.post(
            url,
            data={
                "grant_type": "password",
                "client_id": "admin-cli",
                "username": settings.keycloak_admin,
                "password": settings.keycloak_admin_password,
            },
        )
    if resp.status_code != 200:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "Сервис авторизации временно недоступен",
        )
    return resp.json()["access_token"]


async def register_keycloak_user(
    *,
    email: str,
    password: str,
    first_name: str,
    last_name: str,
) -> None:
    token = await _admin_token()
    url = f"{settings.keycloak_url}/admin/realms/{settings.keycloak_realm}/users"
    payload = {
        "username": email,
        "email": email,
        "firstName": first_name,
        "lastName": last_name,
        "enabled": True,
        "emailVerified": True,
        "credentials": [{"type": "password", "value": password, "temporary": False}],
    }
    async with httpx.AsyncClient(timeout=15) as client:
        resp = await client.post(
            url,
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
            json=payload,
        )
    if resp.status_code == 409:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, "Пользователь с таким email уже зарегистрирован"
        )
    if resp.status_code not in (201, 204):
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            f"Не удалось создать учётную запись ({resp.status_code})",
        )
