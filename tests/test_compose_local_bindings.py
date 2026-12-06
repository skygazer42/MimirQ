from pathlib import Path

import yaml


def _compose(path: str) -> dict:
    return yaml.safe_load(Path(path).read_text(encoding="utf-8"))


def test_infrastructure_host_ports_bind_to_loopback() -> None:
    services = _compose("docker/docker-compose.infra.yml")["services"]

    assert services["mimirq-postgres"]["ports"] == ["127.0.0.1:5432:5432"]
    assert services["mimirq-redis"]["ports"] == ["127.0.0.1:6379:6379"]
    assert services["mimirq-minio"]["ports"] == [
        "127.0.0.1:9001:9001",
        "127.0.0.1:9000:9000",
    ]
    assert services["mimirq-milvus"]["ports"] == [
        "127.0.0.1:19530:19530",
        "127.0.0.1:9091:9091",
    ]


def test_retrieval_dev_api_binds_to_loopback() -> None:
    api = _compose("docker/docker-compose.retrieval-dev.yml")["services"]["mimirq-api"]

    assert api["ports"] == ["127.0.0.1:${BACKEND_PORT:-8000}:8000"]


def test_retrieval_dev_loads_configured_auth_without_requiring_an_env_file() -> None:
    api = _compose("docker/docker-compose.retrieval-dev.yml")["services"]["mimirq-api"]

    assert api["env_file"] == [{"path": "../.env", "required": False}]


def test_web_compose_uses_docker_scoped_api_env_vars_with_same_origin_default() -> None:
    web = _compose("docker/docker-compose.web.yml")["services"]["web"]

    assert web["build"]["args"]["NEXT_PUBLIC_API_URL"] == "${NEXT_PUBLIC_API_URL_DOCKER:-/}"
    assert web["build"]["args"]["NEXT_PUBLIC_ADMIN_CONTACT_URL"] == (
        "${NEXT_PUBLIC_ADMIN_CONTACT_URL:-https://github.com/skygazer42/ragvia/issues}"
    )
    assert web["build"]["args"]["API_INTERNAL_URL"] == "${API_INTERNAL_URL_DOCKER:-http://mimirq-api:8000}"
    assert web["environment"]["NEXT_PUBLIC_API_URL"] == "${NEXT_PUBLIC_API_URL_DOCKER:-/}"
    assert web["environment"]["NEXT_PUBLIC_ADMIN_CONTACT_URL"] == (
        "${NEXT_PUBLIC_ADMIN_CONTACT_URL:-https://github.com/skygazer42/ragvia/issues}"
    )
    assert web["environment"]["API_INTERNAL_URL"] == "${API_INTERNAL_URL_DOCKER:-http://mimirq-api:8000}"


def test_worker_compose_healthcheck_uses_lightweight_arq_check() -> None:
    for path in ("docker/docker-compose.yml", "docker/docker-compose.lite.yml"):
        worker = _compose(path)["services"]["mimirq-worker"]
        assert worker["healthcheck"]["test"] == [
            "CMD",
            "arq",
            "--check",
            "app.tasks.queue.WorkerHealthSettings",
        ]
        assert worker["healthcheck"]["start_period"] == "${WORKER_HEALTHCHECK_START_PERIOD:-45s}"


def test_compose_persists_private_bootstrap_credentials_separately_from_uploads() -> None:
    for name in ("docker-compose.yml", "docker-compose.lite.yml", "docker-compose.retrieval-dev.yml"):
        compose = _compose(f"docker/{name}")
        api = compose["services"]["mimirq-api"]
        assert api["environment"]["INITIAL_ADMIN_CREDENTIALS_FILE"] == (
            "${INITIAL_ADMIN_CREDENTIALS_FILE_DOCKER:-/data/admin/initial-admin.json}"
        )
        assert "admin_data:/data/admin" in api["volumes"]
        assert "admin_data" in compose["volumes"]
