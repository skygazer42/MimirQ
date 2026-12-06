"""Replay recorded model vectors through native Milvus, without live model calls."""

import gzip
import hashlib
import json
from pathlib import Path
from typing import Any
from uuid import UUID

from app.rag.embedding.adapter import LangChainEmbeddingsAdapter
from app.rag.embedding.base import BaseEmbeddingModel
from app.rag.embedding.utils import validate_embedding_vectors
from app.storage.vector.factory import BaseVectorStore
from app.storage.vector.milvus import MilvusAdapter


class RecordedEmbedding(BaseEmbeddingModel):
    def __init__(self, path: Path) -> None:
        with gzip.open(path, "rt", encoding="utf-8") as stream:
            payload = json.load(stream)
        if payload["schema"] != "ragvia.embedding_snapshot.v1":
            raise ValueError("Unsupported embedding snapshot schema")
        super().__init__(model=payload["model"], dimension=payload["dimension"], base_url=payload["api_base"])
        self.vectors = payload["vectors"]
        validate_embedding_vectors(list(self.vectors.values()), count=len(self.vectors), dimension=self.dimension)
        self.snapshot_hash = hashlib.sha256(path.read_bytes()).hexdigest()

    def encode(self, message: str | list[str]) -> list[list[float]]:
        texts = [message] if isinstance(message, str) else message
        return [self.vectors[" ".join(text.split())] for text in texts]

    async def aencode(self, message: str | list[str]) -> list[list[float]]:
        return self.encode(message)


class SampleVectorStore(BaseVectorStore):
    """Bind this run's embedding source to its isolated native vector collection."""

    def __init__(self, adapter: MilvusAdapter, embeddings: LangChainEmbeddingsAdapter) -> None:
        self.adapter = adapter
        self.embeddings = embeddings

    def search(
        self,
        query: str,
        top_k: int,
        score_threshold: float,
        document_ids: list[UUID] | None,
        tenant_id: UUID | None,
        metadata_filter: dict[str, Any] | None = None,
    ) -> list[dict[str, Any]]:
        filters = dict(metadata_filter or {})
        if tenant_id is not None:
            filters["tenant_id"] = str(tenant_id)
        if document_ids:
            filters["document_id"] = {"$in": [str(document_id) for document_id in document_ids]}
        records = self.adapter.search(
            query_vector=self.embeddings.embed_query(query), top_k=top_k, metadata_filter=filters
        )
        return [record for record in records if record["score"] >= score_threshold][:top_k]

    def get_embedding_client(self) -> LangChainEmbeddingsAdapter:
        return self.embeddings
