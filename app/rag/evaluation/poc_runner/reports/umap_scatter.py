import logging
import math
import re
from collections import Counter
from typing import Any, TypedDict

import numpy as np

from app.infrastructure.runtime.dependencies import optional_import

_SCHEMA = "mimirq.dataset_analysis.umap_scatter.v1"
_TOKEN_RE = re.compile(r"(?u)\b\w\w+\b")
logger = logging.getLogger(__name__)


class _ScatterRecord(TypedDict):
    label: str
    kind: str
    group: str
    weight: int
    text: str


class _ScatterPoint(TypedDict):
    label: str
    kind: str
    group: str
    weight: int
    x: float
    y: float


def _document_records(rows: list[dict[str, Any]], *, limit: int) -> list[_ScatterRecord]:
    counts: Counter[str] = Counter()
    for row in rows or []:
        if not isinstance(row, dict):
            continue
        for filename in row.get("final_context_filenames") or []:
            if filename is None:
                continue
            name = str(filename).strip()
            if name:
                counts[name] += 1
    out: list[_ScatterRecord] = []
    for filename, count in counts.most_common(max(1, int(limit or 1))):
        out.append(
            {
                "label": filename,
                "kind": "document",
                "group": "document",
                "weight": count,
                "text": filename,
            }
        )
    return out


def _query_records(rows: list[dict[str, Any]], *, limit: int) -> list[_ScatterRecord]:
    out: list[_ScatterRecord] = []
    for row in list(rows or [])[: max(1, int(limit or 1))]:
        if not isinstance(row, dict):
            continue
        raw_query = row.get("original_query")
        if raw_query is None:
            continue
        query = str(raw_query).strip()
        if not query:
            continue
        is_out_of_scope_candidate = (
            row.get("feedback_polarity") == "negative" and int(row.get("citation_count") or 0) <= 0
        )
        group = "out_of_scope_candidate" if is_out_of_scope_candidate else "query"
        out.append(
            {
                "label": str(row["interaction_id"]) if row.get("interaction_id") is not None else query[:24],
                "kind": "query",
                "group": group,
                "weight": 1,
                "text": query,
            }
        )
    return out


def _build_tfidf_matrix(texts: list[str]) -> np.ndarray:
    tokenized: list[list[str]] = []
    for text in texts:
        tokens = _TOKEN_RE.findall(text.lower())
        if not tokens:
            tokens = [ch for ch in text.lower() if not ch.isspace()]
        tokenized.append(tokens)

    vocab = sorted({token for tokens in tokenized for token in tokens})
    if not vocab:
        return np.zeros((len(texts), 0), dtype=float)

    index = {token: idx for idx, token in enumerate(vocab)}
    n_docs = len(texts)
    tf = np.zeros((n_docs, len(vocab)), dtype=float)
    df = np.zeros(len(vocab), dtype=float)
    for row_idx, tokens in enumerate(tokenized):
        counts = Counter(tokens)
        for token, count in counts.items():
            col_idx = index[token]
            tf[row_idx, col_idx] = float(count)
            df[col_idx] += 1.0

    idf = np.array([math.log((1.0 + n_docs) / (1.0 + freq)) + 1.0 for freq in df], dtype=float)
    matrix = tf * idf
    norms = np.linalg.norm(matrix, axis=1, keepdims=True)
    nonzero = norms[:, 0] > 0.0
    matrix[nonzero] /= norms[nonzero]
    return matrix


def _svd_project_2d(dense: np.ndarray) -> np.ndarray:
    u, singular_values, _ = np.linalg.svd(dense, full_matrices=False)
    coords = np.zeros((dense.shape[0], 2), dtype=float)
    components = min(2, singular_values.size)
    if components > 0:
        projected = u[:, :components] * singular_values[:components]
        for col_idx in range(components):
            col = projected[:, col_idx]
            max_idx = int(np.argmax(np.abs(col)))
            if col[max_idx] < 0.0:
                col = -col
            coords[:, col_idx] = col
    return coords


def _project_points(texts: list[str]) -> tuple[np.ndarray, str]:
    if len(texts) <= 1:
        return np.array([[0.0, 0.0]], dtype=float), "fixed_layout"
    if len(texts) == 2:
        return np.array([[0.0, 0.0], [1.0, 0.0]], dtype=float), "fixed_layout"
    dense = _build_tfidf_matrix(texts)
    umap = optional_import("umap.umap_", feature="dataset_analysis_umap", pip_name="umap-learn")
    umap_projector = getattr(umap, "UMAP", None)
    if umap_projector is None:
        logger.debug("UMAP is unavailable; using the declared SVD projection")
        if dense.shape[1] <= 1:
            zeros = np.zeros((dense.shape[0], 2), dtype=float)
            if dense.shape[1] == 1:
                zeros[:, 0] = dense[:, 0]
            return zeros, "single_feature"
        return _svd_project_2d(dense), "svd"
    projector = umap_projector(
        n_components=2,
        n_neighbors=max(2, min(10, len(texts) - 1)),
        min_dist=0.15,
        metric="cosine",
        random_state=42,
        transform_seed=42,
    )
    return np.asarray(projector.fit_transform(dense), dtype=float), "umap"


def build_umap_scatter(
    rows: list[dict[str, Any]],
    *,
    max_document_points: int = 40,
    max_query_points: int = 80,
) -> dict[str, Any]:
    doc_records = _document_records(rows, limit=max_document_points)
    query_records = _query_records(rows, limit=max_query_points)
    records = doc_records + query_records
    if not records:
        return {"schema": _SCHEMA, "point_count": 0, "points": [], "projection_method": None}

    texts = [item["text"].strip() for item in records]
    coords, projection_method = _project_points(texts)
    points: list[_ScatterPoint] = []
    for idx, item in enumerate(records):
        points.append(
            {
                "label": item["label"],
                "kind": item["kind"],
                "group": item["group"],
                "weight": item["weight"],
                "x": round(float(coords[idx][0]), 6),
                "y": round(float(coords[idx][1]), 6),
            }
        )

    return {
        "schema": _SCHEMA,
        "point_count": len(points),
        "projection_method": projection_method,
        "points": points,
    }
