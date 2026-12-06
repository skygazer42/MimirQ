import hashlib
import json
import time
import uuid
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from langchain_core.documents import Document

from app.api.dependencies import get_current_account_id, get_tenant_id
from app.api.v1.documents import routes as documents_module
from app.infrastructure.database.connection import get_db
from app.services.documents.preview_cache import ParseCacheEntry, preview_parse_cache

chunk_preview_module = documents_module.document_chunk_preview


class _DummyDB:
    pass


def _override_get_db():  # noqa: ANN202
    yield _DummyDB()


def _build_client(monkeypatch, tmp_path: Path) -> tuple[TestClient, uuid.UUID, str]:
    tenant_id = uuid.uuid4()
    account_id = "test-account"

    monkeypatch.setattr(
        chunk_preview_module.dataset_service,
        "ensure_member",
        lambda *_args, **_kwargs: None,
        raising=True,
    )
    monkeypatch.setattr(chunk_preview_module.settings, "UPLOAD_DIR", str(tmp_path), raising=False)
    monkeypatch.setattr(chunk_preview_module.settings, "MAX_FILE_SIZE", 1024 * 1024, raising=False)
    monkeypatch.setattr(chunk_preview_module.settings, "PREVIEW_PARSE_CACHE_ENABLED", True, raising=False)
    monkeypatch.setattr(chunk_preview_module.settings, "PREVIEW_PARSE_CACHE_TTL_SEC", 60, raising=False)
    monkeypatch.setattr(chunk_preview_module.settings, "PREVIEW_PARSE_CACHE_MAX_ENTRIES", 8, raising=False)
    monkeypatch.setattr(chunk_preview_module.settings, "PREVIEW_PARSE_CACHE_VERSION", "test-v1", raising=False)
    monkeypatch.setattr(
        chunk_preview_module,
        "_materialize_extracted_images_for_preview",
        lambda docs, tenant_id, account_id=None: docs,
        raising=True,
    )
    monkeypatch.setattr(
        chunk_preview_module,
        "_materialize_local_images_for_preview",
        lambda docs, tenant_id, account_id=None: docs,
        raising=True,
    )

    def _parse_with_provenance(*_args, **_kwargs):  # noqa: ANN202
        return [Document(page_content="alpha beta", metadata={"page": 1, "page_index": 0})], "stub-parser", None

    monkeypatch.setattr(
        chunk_preview_module.parser_factory,
        "parse_with_provenance",
        _parse_with_provenance,
        raising=True,
    )

    preview_parse_cache.clear()

    app = FastAPI()
    app.dependency_overrides[get_db] = _override_get_db
    app.dependency_overrides[get_tenant_id] = lambda: tenant_id
    app.dependency_overrides[get_current_account_id] = lambda: account_id
    app.include_router(chunk_preview_module.router, prefix="/api/v1/documents")
    return TestClient(app), tenant_id, account_id


def test_chunk_preview_upload_omits_original_text_when_max_chars_zero(monkeypatch, tmp_path: Path) -> None:
    client, _tenant_id, _account_id = _build_client(monkeypatch, tmp_path)

    response = client.post(
        "/api/v1/documents/chunk-preview",
        params={
            "chunk_size": "100",
            "chunk_overlap": "0",
            "include_chunks": "false",
            "include_original_text": "true",
            "original_text_max_chars": "0",
        },
        data={
            "chunk_strategy": "langchain_recursive",
            "parser_backend": "auto",
        },
        files={"file": ("doc.md", b"alpha beta", "text/markdown")},
    )

    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["original_text"] is None
    assert payload["original_text_included"] is False
    assert payload["original_text_truncated"] is False


def test_chunk_preview_by_sha_matches_upload_when_max_chars_zero(monkeypatch, tmp_path: Path) -> None:
    client, tenant_id, account_id = _build_client(monkeypatch, tmp_path)
    sha = hashlib.sha256(b"alpha beta").hexdigest()
    cache_key = f"parse:{tenant_id}:{account_id}:{sha}:.md:auto:test-v1"
    preview_parse_cache.set(
        cache_key,
        ParseCacheEntry(
            created_at_monotonic=time.monotonic(),
            created_at_wall=time.time(),
            file_sha256=sha,
            parser_backend="auto",
            resolved_backend="stub-parser",
            documents=[{"page_content": "alpha beta", "metadata": {"page": 1, "page_index": 0}}],
            total_chars=len("alpha beta"),
        ),
        ttl_sec=60,
        max_entries=8,
    )

    response = client.post(
        "/api/v1/documents/chunk-preview/by-sha",
        params={
            "chunk_size": "100",
            "chunk_overlap": "0",
            "include_chunks": "false",
            "include_original_text": "true",
            "original_text_max_chars": "0",
        },
        data={
            "file_sha256": sha,
            "file_type": "md",
            "filename": "doc.md",
            "chunk_strategy": "langchain_recursive",
            "parser_backend": "auto",
        },
    )

    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["original_text"] is None
    assert payload["original_text_included"] is False
    assert payload["original_text_truncated"] is False


def test_chunk_preview_preserves_all_short_json_fields_in_upload_and_by_sha(monkeypatch, tmp_path: Path) -> None:
    client, _tenant_id, _account_id = _build_client(monkeypatch, tmp_path)
    fields = {f"field_{index:02}": index for index in range(80)}
    text = json.dumps(fields)
    monkeypatch.setattr(chunk_preview_module.settings, "CHUNK_MIN_CHARS", 30)
    monkeypatch.setattr(
        chunk_preview_module.parser_factory,
        "parse_with_provenance",
        lambda *_args, **_kwargs: ([Document(page_content=text)], "stub-parser", None),
    )
    query = {"chunk_size": 1000, "chunk_overlap": 0}
    form = {"chunk_strategy": "json", "pipeline": '{"governance_enabled":false,"chunk_merge_small_min_chars":0}'}

    uploaded = client.post(
        "/api/v1/documents/chunk-preview",
        params=query,
        data=form,
        files={"file": ("fields.md", text.encode(), "text/markdown")},
    )
    assert uploaded.status_code == 200, uploaded.text
    cached = client.post(
        "/api/v1/documents/chunk-preview/by-sha",
        params=query,
        data={**form, "file_sha256": uploaded.json()["file_sha256"], "file_type": "md"},
    )
    assert cached.status_code == 200, cached.text
    for payload in (uploaded.json(), cached.json()):
        assert payload["total_chunks"] == payload["total_chunks_full"] == 80
        assert {
            key: value for chunk in payload["chunks"] for key, value in json.loads(chunk["content"]).items()
        } == fields


def test_chunk_preview_warns_with_exact_filter_counts_and_reasons(monkeypatch, tmp_path: Path) -> None:
    client, _tenant_id, _account_id = _build_client(monkeypatch, tmp_path)
    monkeypatch.setattr(chunk_preview_module.settings, "CHUNK_MIN_CHARS", 30)

    class ProseChunker:
        def split_documents(self, documents: list[Document]) -> list[Document]:
            return [Document(page_content=text) for text in ["x" * 50, "tiny", "short", " \n "]]

    monkeypatch.setattr(chunk_preview_module.chunker_factory, "get_chunker", lambda *_args, **_kwargs: ProseChunker())
    response = client.post(
        "/api/v1/documents/chunk-preview",
        params={"chunk_size": 1000, "chunk_overlap": 0},
        data={"chunk_strategy": "langchain_recursive", "pipeline": '{"governance_enabled":false}'},
        files={"file": ("doc.md", b"alpha beta", "text/markdown")},
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["total_chunks"] == payload["total_chunks_full"] == 1
    assert "dropped 2 chunks: below_min_chars (CHUNK_MIN_CHARS=30)" in payload["warnings"]
    assert "dropped 1 chunks: empty (CHUNK_MIN_CHARS=30)" in payload["warnings"]


@pytest.mark.parametrize("strategy", ["integrated_naive", "integrated_book", "integrated_laws", "integrated_email"])
def test_integrated_preview_discloses_internal_configuration_and_rejects_by_sha(
    monkeypatch,
    tmp_path: Path,
    strategy: str,
) -> None:
    client, _tenant_id, _account_id = _build_client(monkeypatch, tmp_path)
    calls: list[dict] = []

    async def integrated_worker(*, payload: dict, **_kwargs) -> dict:
        calls.append(payload)
        return {"documents": [{"page_content": "Internal preset content.", "metadata": {"chunk_strategy": strategy}}]}

    monkeypatch.setattr(chunk_preview_module, "run_subprocess_worker", integrated_worker)
    response = client.post(
        "/api/v1/documents/chunk-preview",
        params={"chunk_size": 100, "chunk_overlap": 1000},
        data={"chunk_strategy": strategy, "pipeline": '{"governance_enabled":false}'},
        files={"file": ("doc.md", b"source", "text/markdown")},
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["params"]["chunk_size"] == 100
    assert payload["params"]["chunk_overlap"] == 0
    assert any(
        "internal chunking configuration" in warning and "not applied" in warning for warning in payload["warnings"]
    )
    assert len(calls) == 1
    assert calls[0]["action"] == "integrated_chunk"
    assert "chunk_size" not in calls[0] and "chunk_overlap" not in calls[0]
    cached = client.post(
        "/api/v1/documents/chunk-preview/by-sha",
        params={"chunk_size": 100, "chunk_overlap": 1000},
        data={"chunk_strategy": strategy, "file_sha256": "a" * 64, "file_type": "md"},
    )
    assert cached.status_code == 400, cached.text
    assert "do not support by-sha" in cached.json()["detail"]
