from collections import Counter
from dataclasses import asdict

import pytest
from fastapi import HTTPException
from langchain_core.documents import Document

from app.api.schemas.documents import ChunkPreviewFormFields, ChunkPreviewQuery, DocumentPipelineOptions
from app.api.schemas.pipelines import ChunkStrategyInfo
from app.api.utils.document_pipeline_input import to_pipeline_options
from app.api.v1.documents import chunk_preview
from app.api.v1.pipelines.support.capabilities import _pipeline_chunk_strategy_info
from app.rag.ingestion.chunking.capabilities import CHUNK_STRATEGY_PARAMETERS, CHUNKER_CAPABILITIES_BY_NAME
from app.rag.ingestion.chunking.factory import chunker_factory
from app.rag.ingestion.indexing.support import stages
from app.services.documents.ingestion_policy import validate_pipeline_for_strategy


def test_parameter_catalog_covers_every_registered_strategy_and_integrated_preset() -> None:
    assert set(CHUNK_STRATEGY_PARAMETERS) == (
        set(CHUNKER_CAPABILITIES_BY_NAME) | chunker_factory.INTEGRATED_PIPELINE_STRATEGIES
    )
    assert Counter(item.size_role for item in CHUNK_STRATEGY_PARAMETERS.values()) == {
        "primary": 10,
        "threshold": 63,
        "cap": 1,
        "dynamic": 2,
        "ignored": 7,
    }
    assert Counter(item.overlap_role for item in CHUNK_STRATEGY_PARAMETERS.values()) == {
        "primary": 29,
        "fallback": 44,
        "dynamic": 2,
        "ignored": 8,
    }


@pytest.mark.parametrize("strategy", sorted(CHUNK_STRATEGY_PARAMETERS))
def test_capability_response_serializes_the_domain_parameter_contract(strategy: str) -> None:
    info = _pipeline_chunk_strategy_info(strategy)
    assert info.model_dump(include=set(asdict(CHUNK_STRATEGY_PARAMETERS[strategy]))) == asdict(
        CHUNK_STRATEGY_PARAMETERS[strategy]
    )
    assert info.name == strategy
    assert isinstance(info.available, bool)


def test_parameter_schema_defaults_remain_backward_compatible() -> None:
    info = ChunkStrategyInfo(name="existing-client", available=True)
    assert info.size_role == info.overlap_role == "primary"
    assert info.unit == "chars"
    assert (info.size_min, info.size_max, info.overlap_max) == (100, 4000, 1000)
    assert info.supports_by_sha and info.supports_auto_tune
    assert info.size_note is info.overlap_note is None


@pytest.mark.parametrize(
    ("strategy", "size_role", "overlap_role"),
    [
        ("json", "threshold", "fallback"),
        ("markdown", "threshold", "fallback"),
        ("markdown_header", "threshold", "fallback"),
        ("smart_code", "threshold", "fallback"),
        ("policy_manual_structured", "threshold", "fallback"),
        ("laws_structured", "threshold", "fallback"),
        ("book_structured", "threshold", "fallback"),
        ("outline", "threshold", "fallback"),
        ("paper", "threshold", "fallback"),
        ("pdf_layout", "threshold", "primary"),
        ("csv_rows", "threshold", "primary"),
        ("kv_config", "threshold", "primary"),
        ("toml_config", "threshold", "primary"),
        ("jsonl_records", "threshold", "primary"),
        ("glossary", "threshold", "primary"),
        ("auto", "dynamic", "dynamic"),
        ("manuscript", "dynamic", "dynamic"),
        ("separator", "cap", "ignored"),
    ],
)
def test_strategy_roles_describe_the_active_algorithm(strategy: str, size_role: str, overlap_role: str) -> None:
    contract = CHUNK_STRATEGY_PARAMETERS[strategy]
    assert contract.size_role == size_role
    assert contract.overlap_role == overlap_role


@pytest.mark.parametrize(
    "strategy", [name for name, contract in CHUNK_STRATEGY_PARAMETERS.items() if contract.overlap_role == "ignored"]
)
def test_preview_and_ingestion_accept_ignored_overlap_at_or_above_size(strategy: str) -> None:
    config = chunk_preview._build_preview_request_config(
        ChunkPreviewQuery(chunk_size=100, chunk_overlap=1000), ChunkPreviewFormFields(chunk_strategy=strategy)
    )
    assert config.effective_chunk_overlap == 0
    assert any("ignores chunk_overlap" in warning for warning in config.warnings_out)
    assert not CHUNK_STRATEGY_PARAMETERS[strategy].supports_auto_tune
    validate_pipeline_for_strategy(
        dataset_meta={},
        pipeline_options=to_pipeline_options(pipeline=DocumentPipelineOptions(chunk_size=100, chunk_overlap=1000)),
        resolved_chunk_strategy=strategy,
    )


@pytest.mark.parametrize("size", [50, 75, 99])
def test_token_size_below_100_flows_through_pipeline_options_and_preview(size: int) -> None:
    options = to_pipeline_options(pipeline=DocumentPipelineOptions(chunk_size=size, chunk_overlap=0))
    validate_pipeline_for_strategy(dataset_meta={}, pipeline_options=options, resolved_chunk_strategy="langchain_token")
    config = chunk_preview._build_preview_request_config(
        ChunkPreviewQuery(chunk_size=size, chunk_overlap=0), ChunkPreviewFormFields(chunk_strategy="langchain_token")
    )
    assert options.chunk_size == config.chunk_size == size
    assert CHUNK_STRATEGY_PARAMETERS["langchain_token"].unit == "tokens"
    with pytest.raises(HTTPException, match="between 100 and 4000"):
        chunk_preview._build_preview_request_config(
            ChunkPreviewQuery(chunk_size=size, chunk_overlap=0),
            ChunkPreviewFormFields(chunk_strategy="langchain_recursive"),
        )
    with pytest.raises(HTTPException, match="between 100 and 4000"):
        validate_pipeline_for_strategy(
            dataset_meta={}, pipeline_options=options, resolved_chunk_strategy="langchain_recursive"
        )


@pytest.mark.parametrize("strategy", ["langchain_recursive", "langchain_token", "json", "laws_structured", "auto"])
def test_active_overlap_validation_remains_an_explicit_bad_request(strategy: str) -> None:
    with pytest.raises(HTTPException, match="less than chunk_size"):
        chunk_preview._build_preview_request_config(
            ChunkPreviewQuery(chunk_size=100, chunk_overlap=100), ChunkPreviewFormFields(chunk_strategy=strategy)
        )
    with pytest.raises(HTTPException, match="less than chunk_size"):
        validate_pipeline_for_strategy(
            dataset_meta={},
            pipeline_options=to_pipeline_options(pipeline=DocumentPipelineOptions(chunk_size=100, chunk_overlap=100)),
            resolved_chunk_strategy=strategy,
        )


@pytest.mark.parametrize("strategy", ["separator", "markdown_hierarchy", "text_hierarchy", "proposition"])
def test_chunking_stage_zeros_ignored_overlap_before_construction(monkeypatch, strategy: str) -> None:
    seen: list[int] = []
    documents = [Document(page_content="A short sentence. Another sentence.")]

    class RecordingChunker:
        def split_documents(self, documents: list[Document]) -> list[Document]:
            return documents

    def create_chunker(*_args, chunk_overlap: int, **_kwargs) -> RecordingChunker:
        seen.append(chunk_overlap)
        return RecordingChunker()

    monkeypatch.setattr(stages, "_build_separator_chunker", create_chunker)
    monkeypatch.setattr(stages.chunker_factory, "get_chunker", create_chunker)
    result = stages.chunk_documents(
        documents=documents,
        chunk_strategy=strategy,
        chunk_size=100,
        chunk_overlap=1000,
    )
    assert result.chunks == documents
    assert seen == [0]


@pytest.mark.parametrize("minimum", [100, 1000, 2000])
def test_parent_child_preview_and_ingestion_normalize_the_same_minimum(monkeypatch, minimum: int) -> None:
    warnings: list[str] = []
    params = {"min_child_size": str(minimum), "child_ratio": "0.25"}
    preview_params = chunk_preview._resolve_parent_child_chunker_kwargs(
        pipeline_strategy_params=params,
        child_ratio=None,
        min_child_size=None,
        chunk_size=1000,
        warnings_out=warnings,
    )
    seen: list[dict] = []
    create_chunker = stages.chunker_factory.get_chunker

    def record_chunker(*args, **kwargs):
        seen.append(kwargs)
        return create_chunker(*args, **kwargs)

    monkeypatch.setattr(stages.chunker_factory, "get_chunker", record_chunker)
    stages.chunk_documents(
        documents=[Document(page_content="Some content.")],
        chunk_strategy="parent_child",
        chunk_size=1000,
        chunk_overlap=100,
        chunk_strategy_params=params,
    )
    assert preview_params["min_child_size"] == seen[0]["min_child_size"] == min(minimum, 1000)
    assert preview_params["child_ratio"] == seen[0]["child_ratio"] == 0.25
    assert bool(warnings) == (minimum > 1000)


@pytest.mark.parametrize("minimum", [0, 49, 4001])
def test_parent_child_preview_and_ingestion_reject_the_same_invalid_minimum(minimum: int) -> None:
    form = ChunkPreviewFormFields(chunk_strategy="parent_child", min_child_size=minimum)
    config = chunk_preview._build_preview_request_config(ChunkPreviewQuery(chunk_size=1000, chunk_overlap=100), form)
    with pytest.raises(HTTPException, match="min_child_size must be between 50 and 4000"):
        chunk_preview._resolve_preview_pipeline_state(config=config, dataset_meta={}, params=form)
    with pytest.raises(ValueError, match="min_child_size must be between 50 and 4000"):
        stages.chunk_documents(
            documents=[Document(page_content="Some content.")],
            chunk_strategy="parent_child",
            chunk_size=1000,
            chunk_overlap=100,
            chunk_strategy_params={"min_child_size": minimum},
        )


@pytest.mark.parametrize("strategy", ["code", "json"])
def test_parent_child_validation_does_not_apply_to_unused_options_for_other_strategies(strategy: str) -> None:
    result = stages.chunk_documents(
        documents=[Document(page_content='{"x": 1}')],
        chunk_strategy=strategy,
        chunk_size=1000,
        chunk_overlap=0,
        chunk_strategy_params={"min_child_size": 5000},
    )
    assert len(result.chunks) == 1
