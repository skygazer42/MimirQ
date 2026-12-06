import gzip
import json
from unittest.mock import MagicMock
from uuid import uuid4

import pytest

from scripts.sample_embedding_snapshot import RecordedEmbedding, SampleVectorStore


def test_snapshot_replays_vectors_and_rejects_unrecorded_text(tmp_path) -> None:
    path = tmp_path / "snapshot.json.gz"
    with gzip.open(path, "wt", encoding="utf-8") as stream:
        json.dump(
            {
                "schema": "ragvia.embedding_snapshot.v1",
                "model": "source-model",
                "dimension": 2,
                "api_base": "https://api.example.test/v1",
                "vectors": {"a document": [0.6, 0.8]},
            },
            stream,
        )

    model = RecordedEmbedding(path)
    assert model.encode("a\n document") == [[0.6, 0.8]]
    with pytest.raises(KeyError):
        model.encode("unrecorded content")


def test_fixture_vector_search_keeps_identity_filters_and_model_scores() -> None:
    adapter, embeddings = MagicMock(), MagicMock()
    embeddings.embed_query.return_value = [0.6, 0.8]
    adapter.search.return_value = [{"score": 0.8, "chunk_id": "hit"}, {"score": 0.2, "chunk_id": "low"}]
    store = SampleVectorStore(adapter, embeddings)
    tenant_id, document_id = uuid4(), uuid4()

    assert store.search("query", 5, 0.5, [document_id], tenant_id, {"tenant_id": "wrong", "source": "note"}) == [
        {"score": 0.8, "chunk_id": "hit"}
    ]
    adapter.search.assert_called_once_with(
        query_vector=[0.6, 0.8],
        top_k=5,
        metadata_filter={"tenant_id": str(tenant_id), "document_id": {"$in": [str(document_id)]}, "source": "note"},
    )
