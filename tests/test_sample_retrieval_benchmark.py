from unittest.mock import MagicMock
from uuid import uuid4

import pytest
from langchain_core.documents import Document

from scripts import run_sample_retrieval_benchmark as benchmark


@pytest.mark.parametrize("fail_write", [False, True])
def test_fixture_indexes_seed_and_clean_only_owned_collections(monkeypatch, fail_write: bool) -> None:
    from app.infrastructure.config import settings
    from app.rag.retrieval.corpus import CorpusIndex
    from app.services.datasets import embedding_config
    from app.storage.vector import milvus

    client = MagicMock()
    client.has_collection.return_value = True
    monkeypatch.setattr("pymilvus.MilvusClient", lambda **_kwargs: client)
    upsert = MagicMock()
    monkeypatch.setattr(CorpusIndex, "upsert", upsert)
    adapter = MagicMock()
    monkeypatch.setattr(milvus, "get_milvus_adapter", lambda _name: adapter)
    embeddings = MagicMock()
    embeddings.embed_documents.return_value = [[1.0, 0.0]]
    monkeypatch.setattr(embedding_config, "create_embeddings_for_runtime", lambda _runtime: embeddings)
    monkeypatch.setattr(settings, "EMBEDDING_PROVIDER", "deterministic_test")
    monkeypatch.setattr(settings, "EMBEDDING_MODEL", "mimirq-deterministic-test-v1")
    documents = [Document(id="sample-chunk", page_content="sample", metadata={"document_id": "sample-doc"})]
    tenant_id = uuid4()
    if fail_write:
        adapter.add_vectors.side_effect = RuntimeError("vector write failed")

    def run() -> None:
        with benchmark._fixture_indexes(documents=documents, tenant_id=tenant_id) as (corpus, runtime, store):
            assert isinstance(corpus, CorpusIndex)
            assert runtime.provider == "deterministic_test"
            assert runtime.dataset_scoped is False
            assert store.adapter is adapter
            assert runtime.collection_name.startswith("ragvia_sample_")
            upsert.assert_called_once_with(None, tenant_id=tenant_id, documents=documents)
            adapter.add_vectors.assert_called_once_with(
                [{"id": "sample-chunk", "content": "sample", "metadata": {"document_id": "sample-doc"}}],
                embeddings=[[1.0, 0.0]],
            )

    if fail_write:
        with pytest.raises(RuntimeError, match="vector write failed"):
            run()
    else:
        run()

    dropped = [call.kwargs["collection_name"] for call in client.drop_collection.call_args_list]
    assert len(dropped) == 2
    assert len(set(dropped)) == 2
    assert all(name.startswith("ragvia_sample_") for name in dropped)
    client.close.assert_called_once()
