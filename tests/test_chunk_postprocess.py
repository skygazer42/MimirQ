import json

import pytest
from langchain_core.documents import Document

from app.rag.ingestion.chunking.factory import chunker_factory
from app.rag.ingestion.chunking.postprocess import filter_short_chunks
from app.rag.ingestion.chunking.strategies.code.source import JSONChunker


def test_shared_filter_preserves_all_80_json_fields() -> None:
    fields = {f"field_{index:02}": index for index in range(80)}
    chunks = JSONChunker(chunk_size=1000).split_documents([Document(page_content=json.dumps(fields))])

    result = filter_short_chunks(chunks, min_chars=30, preserve_short=lambda chunk: False)

    assert len(result.chunks) == 80
    assert {key: value for chunk in result.chunks for key, value in json.loads(chunk.page_content).items()} == fields
    assert result.dropped_counts == {"empty": 0, "below_min_chars": 0}


@pytest.mark.parametrize("strategy", ["auto", "manuscript"])
def test_detected_json_keeps_all_fields(strategy: str) -> None:
    fields = {f"field_{index:02}": index for index in range(80)}
    chunker = chunker_factory.get_chunker(strategy, chunk_size=1000, chunk_overlap=0)
    chunks = chunker.split_documents([Document(page_content=json.dumps(fields))])
    result = filter_short_chunks(chunks, min_chars=30, preserve_short=lambda chunk: False)
    assert len(result.chunks) == 80
    assert {key: value for chunk in result.chunks for key, value in json.loads(chunk.page_content).items()} == fields


@pytest.mark.parametrize(
    ("strategy", "text"),
    [
        ("kv_config", "PORT=1\n"),
        ("toml_config", "port = 1\n"),
        ("glossary", "CPU: x\nRAM: y\n"),
        ("csv_rows", "row 1: a\nrow 2: b\n"),
        ("jsonl_records", '{"id":1}\n'),
    ],
)
def test_valid_short_records_survive_minimum_floor(strategy: str, text: str) -> None:
    chunker = chunker_factory.get_chunker(strategy, chunk_size=1000, chunk_overlap=0)
    chunks = chunker.split_documents([Document(page_content=text, metadata={"source": index}) for index in range(4)])
    assert len(chunks) >= 4
    assert all(
        not any(key.endswith("_fallback") and value for key, value in chunk.metadata.items()) for chunk in chunks
    )
    result = filter_short_chunks(chunks, min_chars=2000, preserve_short=lambda chunk: False)
    assert result.chunks == chunks
    assert result.dropped_counts == {"empty": 0, "below_min_chars": 0}


@pytest.mark.parametrize(
    "metadata",
    [
        {"_record_identity": {"key": "record-1"}},
        {"_record_identity": {"key": "record-1"}, "chunk_strategy": "json_fallback"},
        {"json_path": "$.zero"},
        {"hierarchy_node_key": "section-1"},
        {"chunk_role": "child"},
        {"structure": {"table": {"title": "values"}}},
        {"doc_type_kwd": "table"},
    ],
)
def test_explicit_structure_protects_non_empty_chunks(metadata: dict) -> None:
    chunks = [Document(page_content="x" * 50), Document(page_content="0", metadata=metadata)]
    result = filter_short_chunks(chunks, min_chars=30, preserve_short=lambda chunk: False)
    assert result.chunks == chunks
    assert result.dropped_counts == {"empty": 0, "below_min_chars": 0}


def test_prose_and_invalid_structured_fallbacks_report_exact_drop_counts() -> None:
    chunks = [
        Document(page_content="A" * 40),
        Document(page_content="tiny", metadata={"chunk_strategy": "json_fallback"}),
        Document(page_content="short", metadata={"chunk_strategy": "kv_config", "kv_fallback": True}),
        Document(page_content=" \n ", metadata={"chunk_strategy": "json", "json_path": "$"}),
    ]
    result = filter_short_chunks(chunks, min_chars=30, preserve_short=lambda chunk: False)
    assert result.chunks == chunks[:1]
    assert result.dropped_counts == {"empty": 1, "below_min_chars": 2}


def test_longest_short_prose_is_kept_without_rescuing_whitespace() -> None:
    chunks = [Document(page_content="a"), Document(page_content="abcd"), Document(page_content=" \n ")]
    result = filter_short_chunks(chunks, min_chars=30, preserve_short=lambda chunk: False)
    assert result.chunks == chunks[1:2]
    assert result.dropped_counts == {"empty": 1, "below_min_chars": 1}


@pytest.mark.parametrize("minimum", [0, 30])
def test_empty_chunks_are_removed_but_asset_only_chunks_are_preserved(minimum: int) -> None:
    chunks = [Document(page_content=" \n "), Document(page_content="", metadata={"img_id": "asset-1"})]
    result = filter_short_chunks(
        chunks, min_chars=minimum, preserve_short=lambda chunk: bool(chunk.metadata.get("img_id"))
    )
    assert result.chunks == chunks[1:2]
    assert result.dropped_counts == {"empty": 1, "below_min_chars": 0}
