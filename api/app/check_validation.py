from fastapi import HTTPException

from app.models import CheckType


def apply_group_field(data: dict) -> dict:
    group = data.pop("group", None)
    if group is not None:
        data["group_name"] = group.strip() or None
    return data


def validate_check_fields(check_type: CheckType, data: dict) -> None:
    url = data.get("url")
    host = data.get("host")
    port = data.get("port")
    keyword = data.get("keyword")

    if check_type in (CheckType.http, CheckType.keyword):
        if not url:
            raise HTTPException(400, "URL обязателен для HTTP и проверки по ключевому слову")
    if check_type == CheckType.keyword and not keyword:
        raise HTTPException(400, "Укажите ключевое слово для поиска на странице")
    if check_type in (CheckType.tcp, CheckType.port):
        if not host:
            raise HTTPException(400, "Укажите хост для TCP-проверки")
        if port is None:
            raise HTTPException(400, "Укажите порт для TCP-проверки")
    if check_type == CheckType.ping and not host:
        raise HTTPException(400, "Укажите хост для ping-проверки")
    if check_type == CheckType.agent and not host:
        raise HTTPException(400, "Укажите имя хоста для агента")
