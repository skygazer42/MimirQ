"""Apply the same minimum-length policy to preview and indexed chunks."""

from collections.abc import Callable
from dataclasses import dataclass
from typing import Literal

from langchain_core.documents import Document

from app.rag.ingestion.chunking.capabilities import CHUNK_STRATEGY_PARAMETERS

_STRUCTURED_STRATEGIES = frozenset(
    name for name, parameters in CHUNK_STRATEGY_PARAMETERS.items() if parameters.size_role == "threshold"
)


@dataclass(frozen=True, slots=True)
class ChunkFilterResult:
    chunks: list[Document]
    dropped_counts: dict[Literal["empty", "below_min_chars"], int]


def _is_structured_chunk(chunk: Document) -> bool:
    meta = chunk.metadata
    if (
        meta.get("json_path")
        or meta.get("_record_identity")
        or meta.get("structure")
        or meta.get("hierarchy_node_key")
        or meta.get("chunk_role") in {"parent", "child", "paragraph", "sentence"}
        or meta.get("doc_type_kwd") == "table"
    ):
        return True
    strategy = meta.get("chunk_strategy")
    # Text fallbacks without record identity remain subject to the prose floor.
    if strategy == "json_fallback" or any(key.endswith("_fallback") and value for key, value in meta.items()):
        return False
    return strategy in _STRUCTURED_STRATEGIES


def filter_short_chunks(
    chunks: list[Document], *, min_chars: int, preserve_short: Callable[[Document], bool]
) -> ChunkFilterResult:
    """Keep non-empty structural units and caller-owned assets; report every discarded chunk."""
    kept: list[Document] = []
    short: list[Document] = []
    dropped_empty = 0
    for chunk in chunks:
        content = chunk.page_content.strip()
        if (content and (len(content) >= min_chars or _is_structured_chunk(chunk))) or preserve_short(chunk):
            kept.append(chunk)
        elif content:
            short.append(chunk)
        else:
            dropped_empty += 1

    # Preserve the established single-short-document behavior, never a whitespace-only fragment.
    dropped_short = len(short)
    if not kept and short:
        kept.append(max(short, key=lambda chunk: len(chunk.page_content.strip())))
        dropped_short -= 1
    return ChunkFilterResult(chunks=kept, dropped_counts={"empty": dropped_empty, "below_min_chars": dropped_short})
