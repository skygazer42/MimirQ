"""Pipeline stage functions and document transformations."""

import asyncio
import datetime as dt
import hashlib
import shutil
import uuid
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import TYPE_CHECKING, Any
from uuid import UUID

from langchain_core.documents import Document
from sqlalchemy.orm import Session

from app.infrastructure.config import settings
from app.models.documents.records import Document as DBDocument
from app.rag.ingestion.chunking.capabilities import CHUNK_STRATEGY_PARAMETERS, reject_retired_chunk_strategy
from app.rag.ingestion.chunking.factory import chunker_factory
from app.rag.ingestion.chunking.roles import classify_chunk_semantic_role, classify_chunk_type
from app.rag.ingestion.chunking.strategies import SeparatorChunker
from app.rag.ingestion.chunking.strategies.text.parent_child import normalize_min_child_size
from app.rag.ingestion.chunking.utils.hierarchical import apply_sequence_hierarchy_metadata
from app.rag.ingestion.governance.deduplication.simhash import simhash64, simhash64_hex
from app.rag.ingestion.governance.markup.markdown_canonical import canonicalize_markdown
from app.rag.ingestion.governance.processor import clean_documents
from app.rag.ingestion.governance.text.normalization import normalize_text
from app.rag.ingestion.indexing.processor import (
    INTEGRATED_PIPELINE_STRATEGIES,
    _build_cancel_check,
    _extract_and_upload_image_to_minio,
    _extract_img_id_from_content,
    _record_processing_metadata,
    _upload_inline_images_to_minio,
)
from app.rag.ingestion.indexing.support.assets import _chunk_has_asset
from app.rag.ingestion.indexing.support.chunk_postprocess import (
    _STALE_CHUNK_CONTENT_METADATA_KEYS,
    _record_identity_key,
)
from app.rag.ingestion.indexing.support.common import (
    _PROCESSOR_CLEANUP_LOG_MESSAGE,
    MIMIRQ_PARSE_DIRNAME,
    REDACTED_MASK,
    SECRET_MASK,
    _commit_document_metadata,
    _log_processor_fallback,
    logger,
)
from app.rag.ingestion.indexing.support.parse_io import (
    _attach_logical_source_metadata,
    _deserialize_documents_from_parse_cache,
    _join_document_page_content,
    _join_original_markdown_for_persistence,
)
from app.rag.ingestion.indexing.support.quality import (
    _build_ocr_quality_summary,
    _build_seal_summary,
    _seal_summary_to_specialty_signals,
)
from app.rag.ingestion.indexing.support.results import (
    ChunkAssetOptions,
    ChunkAssetResult,
    ChunkDedupResult,
    ChunkingResult,
    DocumentCancelledError,
    GovernanceResult,
    InlineAssetResult,
    ParseResult,
)
from app.rag.ingestion.parsing.artifact_stats import compute_document_analytics, compute_parsing_artifact_stats
from app.rag.ingestion.parsing.backends import normalize_parser_backend, require_resolved_parser_backend
from app.rag.ingestion.parsing.enrich.chart_to_data import add_chart_data_blocks
from app.rag.ingestion.parsing.enrich.formula_ocr import add_formula_latex_blocks
from app.rag.ingestion.parsing.enrich.image_caption import add_image_captions
from app.rag.ingestion.parsing.enrich.image_code import add_image_code_blocks
from app.rag.ingestion.parsing.enrich.vlm_image_caption import add_vlm_image_captions
from app.rag.ingestion.parsing.errors import ParsingError, ParsingInternalError
from app.rag.ingestion.parsing.processors.parse_quality_gate import apply_parse_quality_gate_metadata
from app.rag.ingestion.parsing.quality.document_quality import score_document_parse_quality
from app.rag.ingestion.parsing.quality.text_quality import score_parsed_text_quality
from app.rag.ingestion.parsing.routing import route_pdf_backend
from app.rag.ingestion.parsing.subprocess_runner import SubprocessCancelled, run_parser_subprocess
from app.rag.pipeline_plugins.runtime import apply_chunk_python_plugin
from app.services.parsing.cache import ParseCacheEntry as RemoteParseCacheEntry
from app.services.parsing.cache import build_parse_cache_key as build_remote_parse_cache_key
from app.services.parsing.cache import get_parse_cache, set_parse_cache
from app.types.document_metadata import (
    ensure_hierarchy_overlay_metadata,
    infer_chunk_structure,
    normalize_image_metadata,
    normalize_section_metadata,
)
from app.types.indexing import RETRIEVAL_DISPLAY_CONTENT_METADATA_KEY, RETRIEVAL_TEXT_METADATA_KEY

if TYPE_CHECKING:
    from PIL import Image as PILImage


@dataclass
class _InlineAssetStats:
    uploaded: list[str] = field(default_factory=list)
    image_codes_added_total: int = 0
    image_code_audit: dict[str, Any] | None = None
    captions_added_total: int = 0
    caption_backend: str | None = None
    caption_audit: dict[str, Any] | None = None
    formulas_added_total: int = 0
    formula_backend: str | None = None
    formula_audit: dict[str, Any] | None = None
    charts_added_total: int = 0
    chart_backend: str | None = None
    chart_audit: dict[str, Any] | None = None

    def to_result(self, *, documents: list[Document], next_asset_index: int) -> InlineAssetResult:
        return InlineAssetResult(
            documents=documents,
            uploaded_img_ids=self.uploaded,
            next_asset_index=next_asset_index,
            image_codes_added=self.image_codes_added_total,
            image_code_audit=(dict(self.image_code_audit) if self.image_code_audit is not None else None),
            captions_added=self.captions_added_total,
            caption_backend=self.caption_backend,
            caption_audit=(dict(self.caption_audit) if self.caption_audit is not None else None),
            formulas_added=self.formulas_added_total,
            formula_backend=self.formula_backend,
            formula_audit=(dict(self.formula_audit) if self.formula_audit is not None else None),
            charts_added=self.charts_added_total,
            chart_backend=self.chart_backend,
            chart_audit=(dict(self.chart_audit) if self.chart_audit is not None else None),
        )


@dataclass(frozen=True)
class _ChunkAssetDeps:
    append_image_understanding_text: Callable[..., str]
    decode_image_codes: "Callable[[PILImage.Image], dict[str, Any]]"
    derive_image_caption: Callable[..., str]
    infer_visual_kind_from_pixels: "Callable[[PILImage.Image], str]"
    load_image_for_ocr: "Callable[..., tuple[PILImage.Image | None, bool]]"
    ocr_image: Callable[..., str]
    redact_ocr_text: Callable[..., tuple[str, dict[str, int], dict[str, int]]]
    score_chunk_quality: Callable[..., dict[str, Any]]


@dataclass
class _ChunkAssetRuntime:
    dataset_id: str
    resolved_backend: str
    resolved_chunk_strategy: str
    ocr_remaining: int | None
    img_ids: list[str] = field(default_factory=list)
    out_chunks: list[Document] = field(default_factory=list)
    out_idx: int = 0
    seen_ocr_hashes: set[str] = field(default_factory=set)


@dataclass(frozen=True)
class _ImageUnderstandingResult:
    caption: str = ""
    ocr_text: str = ""
    image_code_text: str = ""


def _artifact_root(*, tenant_id: UUID, document_id: UUID, suffix: str) -> Path:
    return (
        Path(settings.UPLOAD_DIR)
        / str(tenant_id)
        / MIMIRQ_PARSE_DIRNAME
        / f"{str(document_id)}-{suffix}-{uuid.uuid4().hex}"
    )


def _cleanup_artifact_root(artifact_root: Path) -> None:
    try:
        shutil.rmtree(artifact_root)
    except FileNotFoundError:
        return
    except OSError as exc:
        logger.debug(_PROCESSOR_CLEANUP_LOG_MESSAGE, exc)


async def _run_parser_job(
    *,
    db: Session,
    tenant_id: UUID,
    document_id: UUID,
    artifact_root: Path,
    payload: dict[str, Any],
    error_prefix: str,
) -> dict[str, Any]:
    cancel_check = _build_cancel_check(db=db, tenant_id=tenant_id, document_id=document_id)

    try:
        return await run_parser_subprocess(
            tenant_id=tenant_id,
            payload=payload,
            cancel_check=cancel_check,
            timeout_sec=float(settings.TASK_JOB_TIMEOUT_SEC),
        )
    except SubprocessCancelled as exc:
        _cleanup_artifact_root(artifact_root)
        raise DocumentCancelledError(str(exc)) from exc
    except asyncio.CancelledError:
        _cleanup_artifact_root(artifact_root)
        raise
    except ParsingError as exc:
        _cleanup_artifact_root(artifact_root)
        logger.info("%s: %s", error_prefix, str(exc)[:200])
        raise
    except BaseException:
        _cleanup_artifact_root(artifact_root)
        raise


async def _run_integrated_pipeline(
    *,
    db: Session,
    db_document: DBDocument,
    file_path: Path,
    document_id: UUID,
    tenant_id: UUID,
    resolved_chunk_strategy: str,
    artifact_dirs: set[str],
) -> ParseResult:
    resolved_backend = "integrated"
    _record_processing_metadata(
        db,
        tenant_id,
        document_id,
        parser_backend=resolved_backend,
        chunk_strategy=resolved_chunk_strategy,
    )
    artifact_root = _artifact_root(tenant_id=tenant_id, document_id=document_id, suffix="integrated")
    artifact_dirs.add(str(artifact_root))
    result = await _run_parser_job(
        db=db,
        tenant_id=tenant_id,
        document_id=document_id,
        artifact_root=artifact_root,
        payload={
            "action": "integrated_chunk",
            "tenant_id": str(tenant_id),
            "file_path": str(file_path),
            "strategy": resolved_chunk_strategy,
            "mode": "ingest",
            "artifact_root": str(artifact_root),
        },
        error_prefix="Integrated pipeline parsing failed",
    )
    try:
        chunks = _deserialize_documents_from_parse_cache(result["documents"])
        if chunks is None:
            raise ValueError("Integrated parser returned null documents")
    except (KeyError, TypeError, ValueError) as exc:
        _cleanup_artifact_root(artifact_root)
        raise ParsingInternalError("Integrated parser returned malformed documents") from exc
    return ParseResult(
        resolved_backend=resolved_backend,
        resolved_chunk_strategy=resolved_chunk_strategy,
        chunks=_attach_logical_source_metadata(chunks, db_document=db_document, file_path=file_path),
    )


def _resolve_pdf_backend(
    *,
    db: Session,
    db_document: DBDocument,
    file_path: Path,
    parser_backend: str | None,
) -> tuple[str | None, dict[str, Any] | None]:
    effective_parser_backend = normalize_parser_backend(parser_backend) if parser_backend is not None else None
    pdf_quality = None
    if file_path.suffix.lower() != ".pdf":
        return effective_parser_backend, pdf_quality

    requested = (parser_backend if parser_backend is not None else "").strip().lower()
    if requested and requested != "auto":
        return effective_parser_backend, pdf_quality

    metadata = db_document.doc_metadata or {}
    quality = metadata.get("pdf_quality")
    cached_quality = dict(quality) if isinstance(quality, dict) and quality.get("score") is not None else None

    effective_parser_backend, pdf_quality = route_pdf_backend(
        file_path,
        parser_backend,
        quality=cached_quality,
        sample_pages=3,
        use_ocr_validation=settings.RAPIDOCR_ENABLED,
    )
    if isinstance(pdf_quality, dict):
        metadata = dict(db_document.doc_metadata or {})
        metadata["pdf_quality"] = pdf_quality
        _commit_document_metadata(db, db_document, metadata)
    return effective_parser_backend, pdf_quality


def _maybe_load_parse_cache(
    *,
    db: Session,
    db_document: DBDocument,
    tenant_id: UUID,
    dataset_id: str,
    effective_parser_backend: str | None,
) -> tuple[str | None, bool, list[Document], str | None]:
    parse_cache_key: str | None = None
    if not bool(settings.PARSE_CACHE_ENABLED) or not bool(settings.MINIO_ENABLED):
        return parse_cache_key, False, [], None
    metadata = dict(db_document.doc_metadata or {})
    try:
        file_sha = metadata.get("file_sha256")
        pipeline_hash = metadata.get("pipeline_hash")
        if pipeline_hash is None or pipeline_hash == "":
            pipeline_hash = metadata.get("active_pipeline_hash")
        if not all(isinstance(value, str) for value in (file_sha, pipeline_hash, effective_parser_backend)):
            return parse_cache_key, False, [], None
        file_sha = file_sha.strip().lower()
        pipeline_hash = pipeline_hash.strip()
        backend_key = effective_parser_backend.strip().lower()
        if not file_sha or not backend_key or not pipeline_hash:
            return parse_cache_key, False, [], None

        parse_cache_key = build_remote_parse_cache_key(
            file_sha256=file_sha,
            resolved_backend=backend_key,
            config_hash=pipeline_hash,
            version=str(settings.PARSE_CACHE_VERSION or "v1"),
        )
        cached, age_ms = get_parse_cache(
            tenant_id=str(tenant_id),
            dataset_id=str(dataset_id),
            cache_key=parse_cache_key,
            ttl_sec=int(settings.PARSE_CACHE_TTL_SEC or 0),
            max_bytes=int(settings.PARSE_CACHE_MAX_BYTES or 0),
        )
        if cached is None:
            return parse_cache_key, False, [], None
        documents = _deserialize_documents_from_parse_cache(cached.documents)
        if not documents:
            return parse_cache_key, False, [], None

        meta_patch = dict(metadata)
        meta_patch["parse_cache"] = {
            "schema": "mimirq.parse_cache_hit.v1",
            "hit": True,
            "age_ms": int(age_ms or 0),
            "backend": cached.resolved_backend,
        }
    except Exception as exc:
        _log_processor_fallback("run", exc)
        return parse_cache_key, False, [], None
    _commit_document_metadata(db, db_document, meta_patch)
    return parse_cache_key, True, documents, cached.resolved_backend


async def _parse_documents(
    *,
    db: Session,
    file_path: Path,
    document_id: UUID,
    tenant_id: UUID,
    dataset_id: str,
    effective_parser_backend: str | None,
    pdf_quality: dict[str, Any] | None,
    html_xpath: str | None,
    artifact_dirs: set[str],
) -> tuple[dict[str, Any], list[Document]]:
    artifact_root = _artifact_root(tenant_id=tenant_id, document_id=document_id, suffix="parse")
    artifact_dirs.add(str(artifact_root))
    payload: dict[str, Any] = {
        "action": "parse_documents",
        "tenant_id": str(tenant_id),
        "file_path": str(file_path),
        "parser_backend": effective_parser_backend,
        "mode": "ingest",
        "dataset_id": dataset_id,
        "document_id": str(document_id),
        "pdf_quality": pdf_quality,
        "artifact_root": str(artifact_root),
    }
    if isinstance(html_xpath, str) and html_xpath.strip():
        payload["html_xpath"] = html_xpath.strip()

    parsed = await _run_parser_job(
        db=db,
        tenant_id=tenant_id,
        document_id=document_id,
        artifact_root=artifact_root,
        payload=payload,
        error_prefix="Parsing failed",
    )
    try:
        parsed = {**parsed, "resolved_backend": require_resolved_parser_backend(parsed["resolved_backend"])}
        documents = _deserialize_documents_from_parse_cache(parsed["documents"])
        if documents is None:
            raise ValueError("Parser returned null documents")
    except (KeyError, TypeError, ValueError) as exc:
        _cleanup_artifact_root(artifact_root)
        raise ParsingInternalError("Parser returned malformed documents") from exc
    return parsed, documents


def _persist_parse_provenance(db: Session, db_document: DBDocument, parsed: dict[str, Any] | None) -> None:
    provenance = parsed.get("provenance") if parsed is not None else None
    if not isinstance(provenance, dict) or not provenance:
        return
    metadata = dict(db_document.doc_metadata or {})
    metadata["parse_provenance"] = provenance
    _commit_document_metadata(db, db_document, metadata)


def _persist_parse_quality(
    *,
    db: Session,
    db_document: DBDocument,
    documents: list[Document],
    pdf_quality: dict[str, Any] | None,
) -> None:
    metadata = dict(db_document.doc_metadata or {})
    try:
        joined = _join_document_page_content(documents)
        quality = score_parsed_text_quality(joined).to_dict()
        seal_summary = _build_seal_summary(documents)
        specialty_signals = _seal_summary_to_specialty_signals(seal_summary)
        ocr_summary = _build_ocr_quality_summary(
            documents,
            low_confidence_threshold=float(settings.PARSE_QUALITY_OCR_LOW_CONFIDENCE_THRESHOLD),
        )
        metadata["parsed_text_quality"] = quality
        metadata["parse_quality"] = score_document_parse_quality(
            pdf_quality=(pdf_quality if isinstance(pdf_quality, dict) else None),
            parsed_text_quality=quality,
            specialty_signals=specialty_signals,
        )
        if seal_summary is not None:
            metadata["seal_summary"] = seal_summary
        if ocr_summary is not None:
            metadata["ocr"] = ocr_summary
        metadata.update(
            compute_parsing_artifact_stats(
                documents=documents,
                original_markdown=_join_original_markdown_for_persistence(documents),
                markdown=joined,
                pdf_quality=(pdf_quality if isinstance(pdf_quality, dict) else None),
            )
        )
        try:
            metadata["document_analytics_raw"] = compute_document_analytics(
                markdown=joined,
                documents=documents,
                pdf_quality=(pdf_quality if isinstance(pdf_quality, dict) else None),
                detect_language=bool(settings.GOVERNANCE_DETECT_LANGUAGE),
                language_min_chars=int(settings.GOVERNANCE_LANGUAGE_MIN_CHARS or 40),
            ).to_dict()
        except Exception as exc:
            logger.debug(_PROCESSOR_CLEANUP_LOG_MESSAGE, exc)
        metadata = apply_parse_quality_gate_metadata(metadata)
    except Exception as exc:
        logger.debug(_PROCESSOR_CLEANUP_LOG_MESSAGE, exc)
        return
    _commit_document_metadata(db, db_document, metadata)


def _maybe_write_parse_cache(
    *,
    db_document: DBDocument,
    tenant_id: UUID,
    dataset_id: str,
    parse_cache_key: str | None,
    parse_cache_hit: bool,
    documents: list[Document],
    resolved_backend: str,
) -> None:
    if parse_cache_hit or not parse_cache_key or not documents:
        return
    metadata = dict(db_document.doc_metadata or {})
    try:
        file_sha = metadata["file_sha256"].strip().lower()
        pipeline_hash = metadata.get("pipeline_hash")
        if pipeline_hash is None or pipeline_hash == "":
            pipeline_hash = metadata.get("active_pipeline_hash")
        pipeline_hash = pipeline_hash.strip()
        entry = RemoteParseCacheEntry(
            created_at=dt.datetime.now(dt.UTC).replace(microsecond=0).isoformat(),
            file_sha256=file_sha,
            resolved_backend=resolved_backend,
            config_hash=pipeline_hash,
            documents=[
                {
                    "page_content": str(doc.page_content),
                    "metadata": dict(doc.metadata or {}),
                    "id": str(doc.id) if isinstance(getattr(doc, "id", None), str) else None,
                }
                for doc in documents
            ],
        )
        set_parse_cache(
            tenant_id=str(tenant_id),
            dataset_id=str(dataset_id),
            cache_key=parse_cache_key,
            entry=entry,
            max_bytes=int(settings.PARSE_CACHE_MAX_BYTES or 0),
        )
    except Exception as exc:
        logger.debug(_PROCESSOR_CLEANUP_LOG_MESSAGE, exc)


async def parse_document(
    *,
    db: Session,
    db_document: DBDocument,
    file_path: Path,
    document_id: UUID,
    tenant_id: UUID,
    dataset_id: str,
    parser_backend: str | None,
    chunk_strategy: str | None,
    artifact_dirs: set[str],
    html_xpath: str | None = None,
) -> ParseResult:
    # IMPORTANT: resolve strategy first so defaults (e.g. DEFAULT_CHUNK_STRATEGY)
    # are honored consistently (including integrated_* strategies).
    resolved_chunk_strategy = chunker_factory.resolve_strategy(chunk_strategy)
    if resolved_chunk_strategy in INTEGRATED_PIPELINE_STRATEGIES:
        return await _run_integrated_pipeline(
            db=db,
            db_document=db_document,
            file_path=file_path,
            document_id=document_id,
            tenant_id=tenant_id,
            resolved_chunk_strategy=resolved_chunk_strategy,
            artifact_dirs=artifact_dirs,
        )

    logger.info("Parsing document: %s", file_path)
    effective_parser_backend, pdf_quality = _resolve_pdf_backend(
        db=db,
        db_document=db_document,
        file_path=file_path,
        parser_backend=parser_backend,
    )
    parse_cache_key, parse_cache_hit, documents, resolved_backend = _maybe_load_parse_cache(
        db=db,
        db_document=db_document,
        tenant_id=tenant_id,
        dataset_id=dataset_id,
        effective_parser_backend=effective_parser_backend,
    )

    parsed: dict[str, Any] | None = None

    if not parse_cache_hit:
        parsed, documents = await _parse_documents(
            db=db,
            file_path=file_path,
            document_id=document_id,
            tenant_id=tenant_id,
            dataset_id=dataset_id,
            effective_parser_backend=effective_parser_backend,
            pdf_quality=(pdf_quality if isinstance(pdf_quality, dict) else None),
            html_xpath=html_xpath,
            artifact_dirs=artifact_dirs,
        )
        resolved_backend = parsed["resolved_backend"]

    documents = _attach_logical_source_metadata(documents, db_document=db_document, file_path=file_path)
    _persist_parse_provenance(db, db_document, parsed)
    _persist_parse_quality(
        db=db,
        db_document=db_document,
        documents=documents,
        pdf_quality=(pdf_quality if isinstance(pdf_quality, dict) else None),
    )
    _maybe_write_parse_cache(
        db_document=db_document,
        tenant_id=tenant_id,
        dataset_id=dataset_id,
        parse_cache_key=parse_cache_key,
        parse_cache_hit=parse_cache_hit,
        documents=documents,
        resolved_backend=resolved_backend,
    )
    _record_processing_metadata(
        db,
        tenant_id,
        document_id,
        parser_backend=resolved_backend,
        chunk_strategy=resolved_chunk_strategy,
    )
    return ParseResult(
        resolved_backend=resolved_backend,
        resolved_chunk_strategy=resolved_chunk_strategy,
        documents=documents,
    )


def _resolve_origin_path(origin_path: Path, metadata: dict[str, Any]) -> Path:
    base_dir = metadata.get("asset_base_dir")
    if isinstance(base_dir, str) and base_dir.strip():
        return Path(base_dir.strip())
    return origin_path


def _append_derived_elements(
    metadata: dict[str, Any],
    raw_elements: list[dict[str, Any]] | None,
    *,
    prefix: str,
) -> None:
    if not raw_elements:
        return

    derived = [item for item in (metadata.get("derived_elements") or []) if isinstance(item, dict)]
    page_hint = metadata.get("element_page") if metadata.get("element_page") is not None else metadata.get("page")
    for raw_element in raw_elements:
        item = dict(raw_element)
        if item.get("page") is None and page_hint is not None:
            item["page"] = page_hint
        item_id = item.get("id")
        if item_id is None or not str(item_id).strip():
            page_part = item.get("page") if item.get("page") is not None else "na"
            item["id"] = f"{prefix}:{page_part}:{len(derived)}"
        derived.append(item)
    if derived:
        metadata["derived_elements"] = derived


def _apply_image_code_enrichment(
    *,
    content: str,
    origin_path: Path,
    metadata: dict[str, Any],
    stats: _InlineAssetStats,
) -> str:
    if not content:
        return content
    content, added, audit = add_image_code_blocks(content, origin_path=origin_path)
    stats.image_codes_added_total += added
    stats.image_code_audit = audit.to_dict()
    _append_derived_elements(metadata, audit.code_elements, prefix="image_code")
    return content


def _apply_formula_enrichment(
    *,
    content: str,
    origin_path: Path,
    metadata: dict[str, Any],
    formula_url: str,
    enabled: bool,
    stats: _InlineAssetStats,
) -> str:
    if not enabled or not content:
        return content
    content, added, audit = add_formula_latex_blocks(
        content,
        origin_path=origin_path,
        api_url=formula_url,
        timeout_sec=settings.FORMULA_OCR_TIMEOUT_SEC,
        max_images=settings.FORMULA_OCR_MAX_IMAGES,
        max_image_bytes=settings.FORMULA_OCR_MAX_IMAGE_BYTES,
        max_latex_chars=settings.FORMULA_OCR_MAX_LATEX_CHARS,
    )
    stats.formulas_added_total += added
    stats.formula_backend = "formula_http"
    stats.formula_audit = audit.to_dict()
    _append_derived_elements(metadata, audit.formula_elements, prefix="formula_ocr")
    return content


def _apply_chart_enrichment(
    *,
    content: str,
    origin_path: Path,
    enabled: bool,
    stats: _InlineAssetStats,
) -> str:
    if not enabled or not content:
        return content
    content, added, audit = add_chart_data_blocks(
        content,
        origin_path=origin_path,
        max_images=settings.CHART_TO_DATA_MAX_IMAGES,
        max_image_bytes=settings.CHART_TO_DATA_MAX_IMAGE_BYTES,
        timeout_sec=settings.CHART_TO_DATA_TIMEOUT_SEC,
    )
    stats.charts_added_total += added
    stats.chart_backend = "chart_http"
    stats.chart_audit = audit.to_dict()
    return content


def _apply_caption_enrichment(
    *,
    content: str,
    origin_path: Path,
    enabled: bool,
    stats: _InlineAssetStats,
) -> str:
    if not enabled:
        return content
    if settings.IMAGE_CAPTION_VLM_ENABLED:
        content, added, audit = add_vlm_image_captions(
            content,
            origin_path=origin_path,
            api_url=settings.IMAGE_CAPTION_VLM_API_URL,
            timeout_sec=settings.IMAGE_CAPTION_VLM_TIMEOUT_SEC,
            max_images=settings.IMAGE_CAPTION_VLM_MAX_IMAGES,
            max_image_bytes=settings.IMAGE_CAPTION_VLM_MAX_IMAGE_BYTES,
            max_caption_chars=settings.IMAGE_CAPTION_VLM_MAX_CAPTION_CHARS,
        )
        stats.captions_added_total += added
        stats.caption_backend = "vlm_http"
        stats.caption_audit = audit.to_dict()
        return content

    content, added = add_image_captions(content)
    stats.captions_added_total += added
    stats.caption_backend = "heuristic"
    return content


def _upload_inline_assets(
    *,
    content: str,
    enabled: bool,
    tenant_id: UUID,
    dataset_id: str,
    document_id: UUID,
    inline_cache: dict[str, str],
    asset_idx: int,
    origin_path: Path,
    stats: _InlineAssetStats,
) -> tuple[str, int]:
    if not enabled:
        return content, asset_idx

    new_content, new_img_ids, next_asset_index = _upload_inline_images_to_minio(
        markdown_text=content,
        tenant_id=str(tenant_id),
        dataset_id=dataset_id,
        document_id=str(document_id),
        cache=inline_cache,
        start_index=asset_idx,
        origin_path=origin_path,
    )
    stats.uploaded.extend(new_img_ids)
    return new_content, next_asset_index


def enrich_inline_assets(
    *,
    documents: list[Document],
    tenant_id: UUID,
    dataset_id: str,
    document_id: UUID,
    origin_path: Path,
    start_index: int = 0,
    image_caption_enabled: bool = False,
) -> InlineAssetResult:
    upload_enabled = bool(settings.MINIO_ENABLED)
    caption_enabled = bool(image_caption_enabled)
    formula_url = str(settings.FORMULA_OCR_API_URL).strip()
    formula_enabled = bool(settings.FORMULA_OCR_ENABLED) and bool(formula_url)
    chart_enabled = bool(settings.CHART_TO_DATA_ENABLED) and bool(str(settings.CHART_TO_DATA_API_URL).strip())
    inline_cache: dict[str, str] = {}
    asset_idx = int(start_index or 0)
    processed_docs: list[Document] = []
    stats = _InlineAssetStats()

    for doc in documents:
        content = doc.page_content
        original_meta = dict(doc.metadata)
        origin_for_doc = _resolve_origin_path(origin_path, original_meta)

        next_content = content
        next_meta = dict(original_meta)
        next_content = _apply_image_code_enrichment(
            content=next_content,
            origin_path=origin_for_doc,
            metadata=next_meta,
            stats=stats,
        )
        next_content = _apply_formula_enrichment(
            content=next_content,
            origin_path=origin_for_doc,
            metadata=next_meta,
            formula_url=formula_url,
            enabled=formula_enabled,
            stats=stats,
        )
        next_content = _apply_chart_enrichment(
            content=next_content,
            origin_path=origin_for_doc,
            enabled=chart_enabled,
            stats=stats,
        )
        next_content = _apply_caption_enrichment(
            content=next_content,
            origin_path=origin_for_doc,
            enabled=caption_enabled,
            stats=stats,
        )
        new_content, asset_idx = _upload_inline_assets(
            content=next_content,
            enabled=upload_enabled,
            tenant_id=tenant_id,
            dataset_id=dataset_id,
            document_id=document_id,
            inline_cache=inline_cache,
            asset_idx=asset_idx,
            origin_path=origin_for_doc,
            stats=stats,
        )
        if new_content != content or next_meta != original_meta:
            processed_docs.append(Document(page_content=new_content, metadata=next_meta, id=doc.id))
        else:
            processed_docs.append(doc)

    return stats.to_result(documents=processed_docs, next_asset_index=asset_idx)


def govern_documents(
    *,
    items: list[Document],
    enabled: bool,
    kwargs: dict[str, Any],
) -> GovernanceResult:
    if not enabled:
        return GovernanceResult(items=items, stats=None)
    cleaned, stats = clean_documents(items, **kwargs)
    return GovernanceResult(items=cleaned, stats=stats)


def normalize_documents(*, items: list[Document]) -> list[Document]:
    """Applies conservative text and Markdown normalization before governance/chunking."""
    if not items:
        return items
    out: list[Document] = []
    for doc in items:
        raw = doc.page_content
        normalized = normalize_text(raw, normalize_line_endings=True, remove_control_chars=True)
        canon = canonicalize_markdown(normalized)
        meta = dict(doc.metadata)
        meta["text_normalized"] = True
        meta["text_normalized_changed"] = bool(normalized != raw)
        meta["markdown_canonicalized"] = True
        meta["markdown_canonical_changed"] = canon.changed
        meta["markdown_canonical_stats"] = {
            "headings_changed": canon.headings_changed,
            "list_markers_changed": canon.list_markers_changed,
            "ordered_list_markers_changed": canon.ordered_list_markers_changed,
            "code_fences_changed": canon.code_fences_changed,
            "tables": canon.tables,
            "table_rows_changed": canon.table_rows_changed,
        }
        out.append(Document(page_content=canon.text, metadata=meta, id=doc.id))
    return out


def chunk_documents(
    *,
    documents: list[Document],
    chunk_strategy: str,
    chunk_size: int,
    chunk_overlap: int,
    chunk_strategy_params: dict[str, Any] | None = None,
    chunk_python_plugin: str = "",
    chunk_python_params: dict[str, Any] | None = None,
) -> ChunkingResult:
    reject_retired_chunk_strategy(chunk_strategy)
    logger.info("Chunking document into smaller pieces...")
    params = dict((chunk_strategy_params if chunk_strategy_params is not None else {}))
    plugin_ref = chunk_python_plugin.strip()
    if plugin_ref:
        if chunk_overlap >= chunk_size:
            raise ValueError("chunk_overlap must be less than chunk_size")
        return ChunkingResult(
            chunks=apply_chunk_python_plugin(
                documents,
                plugin_ref=plugin_ref,
                params={**params, **dict(chunk_python_params if chunk_python_params is not None else {})},
                context={
                    "chunk_strategy": chunk_strategy,
                    "chunk_size": int(chunk_size),
                    "chunk_overlap": int(chunk_overlap),
                },
            )
        )

    resolved_strategy = chunker_factory.resolve_strategy(chunk_strategy)
    parameters = CHUNK_STRATEGY_PARAMETERS[resolved_strategy]
    if parameters.overlap_role == "ignored":
        chunk_overlap = 0
    elif chunk_overlap >= chunk_size:
        raise ValueError("chunk_overlap must be less than chunk_size")

    # Separator chunking needs preset/custom mapping (preview supports this too).
    if resolved_strategy == "separator":
        chunker = _build_separator_chunker(
            params=params,
            chunk_size=chunk_size,
            chunk_overlap=chunk_overlap,
        )
    else:
        normalized_params = _coerce_chunk_strategy_params(params)
        if resolved_strategy == "parent_child" and "min_child_size" in normalized_params:
            normalized_params["min_child_size"] = normalize_min_child_size(
                normalized_params["min_child_size"], chunk_size=chunk_size
            )
        chunker = chunker_factory.get_chunker(
            resolved_strategy,
            chunk_size=chunk_size,
            chunk_overlap=chunk_overlap,
            **normalized_params,
        )
    return ChunkingResult(chunks=chunker.split_documents(documents))


def _chunking_bool(value: object) -> bool | None:
    if value is None:
        return None
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return bool(value)
    if isinstance(value, str):
        normalized = value.strip().lower()
        if normalized in {"1", "true", "yes", "y", "on"}:
            return True
        if normalized in {"0", "false", "no", "n", "off"}:
            return False
    return None


def _chunking_int(value: object) -> int | None:
    if value is None:
        return None
    if isinstance(value, bool):
        return int(value)
    if isinstance(value, (int, float)):
        try:
            return int(value)
        except (TypeError, ValueError, AttributeError):
            return None
    if isinstance(value, str):
        try:
            return int(float(value.strip()))
        except (TypeError, ValueError, AttributeError):
            return None
    return None


def _chunking_float(value: object) -> float | None:
    if value is None:
        return None
    if isinstance(value, bool):
        return float(value)
    if isinstance(value, (int, float)):
        try:
            return float(value)
        except (TypeError, ValueError, AttributeError):
            return None
    if isinstance(value, str):
        try:
            return float(value.strip())
        except (TypeError, ValueError, AttributeError):
            return None
    return None


def _decode_separator_value(raw_value: object) -> str:
    separator = str(raw_value) or "\n\n" if raw_value is not None else "\n\n"
    try:
        import json as _json  # local import to keep module deps minimal

        escaped = separator.replace('"', '\\"')
        return str(_json.loads(f'"{escaped}"'))
    except Exception as exc:
        logger.debug(_PROCESSOR_CLEANUP_LOG_MESSAGE, exc)
        return separator


def _build_separator_chunker(
    *,
    params: dict[str, Any],
    chunk_size: int,
    chunk_overlap: int,
) -> SeparatorChunker:
    raw_preset = params.get("separator_preset")
    preset = str(raw_preset).strip() or "paragraph" if raw_preset is not None else "paragraph"
    if preset != "custom":
        separator = SeparatorChunker.PRESET_SEPARATORS.get(preset)
        if separator is None:
            raise ValueError(f"Invalid separator_preset: {preset}")
    else:
        raw_value = params.get("separator")
        if raw_value is None:
            raw_value = params.get("separator_custom")
        separator = _decode_separator_value(raw_value)

    keep_separator = _chunking_bool(params.get("keep_separator"))
    max_chunk_size = _chunking_int(params.get("separator_max_chunk_size"))
    if max_chunk_size is None:
        max_chunk_size = _chunking_int(params.get("max_chunk_size"))
    return SeparatorChunker(
        chunk_size=chunk_size,
        chunk_overlap=chunk_overlap,
        separator=separator,
        keep_separator=(True if keep_separator is None else keep_separator),
        max_chunk_size=int(max_chunk_size or 0),
    )


def _coerce_chunk_strategy_params(params: dict[str, Any]) -> dict[str, Any]:
    normalized = dict(params)
    if "child_ratio" in normalized:
        child_ratio = _chunking_float(normalized.get("child_ratio"))
        if child_ratio is not None:
            normalized["child_ratio"] = child_ratio
    if "min_child_size" in normalized:
        min_child_size = _chunking_int(normalized.get("min_child_size"))
        if min_child_size is not None:
            normalized["min_child_size"] = min_child_size
    return normalized


def deduplicate_chunks(*, chunks: list[Document], enabled: bool) -> ChunkDedupResult:
    """
    Drop exact-duplicate *text* chunks within a single document.

    Notes:
    - Keeps image/table-related chunks even if their text matches (assets matter).
    - Uses a normalized content hash for comparison (line endings/control chars).
    """
    if not enabled or not chunks:
        return ChunkDedupResult(chunks=chunks, duplicates_dropped=0)

    seen: set[tuple[str, str | None]] = set()
    out: list[Document] = []
    dropped = 0

    for c in chunks:
        digest, meta = _chunk_digest_metadata(c)
        if _duplicate_text_chunk(digest=digest, meta=meta, seen=seen):
            dropped += 1
            continue

        out.append(Document(page_content=c.page_content, metadata=meta, id=c.id))

    return ChunkDedupResult(chunks=out, duplicates_dropped=dropped)


def _chunk_digest_metadata(chunk: Document) -> tuple[str, dict[str, Any]]:
    raw = chunk.page_content
    normalized = normalize_text(raw, normalize_line_endings=True, remove_control_chars=True)
    digest = hashlib.sha256(normalized.strip().encode("utf-8", "ignore")).hexdigest()

    meta = dict(chunk.metadata)
    meta.setdefault("content_hash", digest)
    meta.setdefault("content_hash_algo", "sha256")
    meta.setdefault("content_len", len(normalized.strip()))
    return digest, meta


def _duplicate_text_chunk(
    *,
    digest: str,
    meta: dict[str, Any],
    seen: set[tuple[str, str | None]],
) -> bool:
    if _chunk_has_asset(meta):
        return False
    dedup_key = (digest, _record_identity_key(meta))
    if dedup_key in seen:
        return True
    seen.add(dedup_key)
    return False


def _load_deps() -> _ChunkAssetDeps:
    from app.rag.ingestion.parsing.enrich.image_understanding import (
        append_image_understanding_text,
        decode_image_codes,
        derive_image_caption,
        infer_visual_kind_from_pixels,
        load_image_for_ocr,
        ocr_image,
    )
    from app.rag.ingestion.parsing.enrich.ocr_redaction import redact_ocr_text
    from app.services.chunking.quality_scoring import score_chunk_quality

    return _ChunkAssetDeps(
        append_image_understanding_text=append_image_understanding_text,
        decode_image_codes=decode_image_codes,
        derive_image_caption=derive_image_caption,
        infer_visual_kind_from_pixels=infer_visual_kind_from_pixels,
        load_image_for_ocr=load_image_for_ocr,
        ocr_image=ocr_image,
        redact_ocr_text=redact_ocr_text,
        score_chunk_quality=score_chunk_quality,
    )


def _base_chunk_metadata(
    *,
    chunk: Document,
    document_id: UUID,
    idx: int,
    runtime: _ChunkAssetRuntime,
) -> dict[str, Any]:
    metadata = dict(chunk.metadata)
    metadata.setdefault("dataset_id", str(runtime.dataset_id))
    metadata["document_id"] = str(document_id)
    metadata["chunk_index"] = idx
    metadata["parser_backend"] = runtime.resolved_backend
    metadata.setdefault("chunk_strategy", runtime.resolved_chunk_strategy)
    metadata["resolved_chunk_strategy"] = runtime.resolved_chunk_strategy
    metadata.setdefault("chunk_key", f"{str(document_id)}:{idx}")
    normalize_section_metadata(metadata)
    ensure_hierarchy_overlay_metadata(metadata, document_id=str(document_id), chunk_index=idx)
    return metadata


def _needs_image_inspection(meta: dict[str, Any], *, image_ocr_enabled: bool, ocr_remaining: int | None) -> bool:
    visual_kind = meta.get("visual_kind")
    image_code_text = meta.get("image_code_text")
    return (
        not (isinstance(visual_kind, str) and visual_kind.strip())
        or not (isinstance(image_code_text, str) and image_code_text.strip())
        or (bool(image_ocr_enabled) and (ocr_remaining is None or ocr_remaining > 0))
    )


def _derive_caption(
    *,
    chunk: Document,
    meta: dict[str, Any],
    enabled: bool,
    deps: _ChunkAssetDeps,
) -> str:
    if not enabled:
        return ""
    try:
        return deps.derive_image_caption(chunk.page_content, meta)
    except Exception as exc:
        _log_processor_fallback("run", exc)
        return ""


def _apply_code_info(meta: dict[str, Any], code_info: dict[str, Any]) -> str:
    image_code_text = code_info.get("text", "")
    if image_code_text:
        meta["image_code_text"] = image_code_text
        meta["image_code_values"] = list(code_info["values"])
    visual_kind = code_info.get("visual_kind", "")
    if visual_kind:
        meta["visual_kind"] = visual_kind
    return image_code_text


def _ensure_visual_kind(meta: dict[str, Any], img: "PILImage.Image", deps: _ChunkAssetDeps) -> None:
    existing = meta.get("visual_kind")
    if isinstance(existing, str) and existing.strip():
        return
    try:
        visual_kind = deps.infer_visual_kind_from_pixels(img)
    except Exception as exc:
        _log_processor_fallback("run", exc)
        visual_kind = ""
    if visual_kind:
        meta["visual_kind"] = visual_kind


def _maybe_read_ocr(
    *,
    img: "PILImage.Image",
    image_ocr_enabled: bool,
    image_ocr_max_chars: int,
    ocr_remaining: int | None,
    deps: _ChunkAssetDeps,
) -> tuple[str, int | None]:
    if not image_ocr_enabled or (ocr_remaining is not None and ocr_remaining <= 0):
        return "", ocr_remaining
    ocr_text = deps.ocr_image(img, _max_chars=int(image_ocr_max_chars))
    if ocr_remaining is None:
        return ocr_text, None
    return ocr_text, (ocr_remaining - 1)


def _inspect_image(
    *,
    meta: dict[str, Any],
    tenant_id: UUID,
    image_ocr_enabled: bool,
    image_ocr_max_chars: int,
    ocr_remaining: int | None,
    deps: _ChunkAssetDeps,
) -> tuple[str, str, int | None]:
    if not _needs_image_inspection(
        meta,
        image_ocr_enabled=image_ocr_enabled,
        ocr_remaining=ocr_remaining,
    ):
        return "", "", ocr_remaining

    img, should_close = deps.load_image_for_ocr(meta, _tenant_id=str(tenant_id))
    try:
        if img is None:
            return "", "", ocr_remaining
        try:
            code_info = deps.decode_image_codes(img)
        except Exception as exc:
            _log_processor_fallback("run", exc)
            code_info = {}
        image_code_text = _apply_code_info(meta, code_info)
        _ensure_visual_kind(meta, img, deps)
        ocr_text, next_remaining = _maybe_read_ocr(
            img=img,
            image_ocr_enabled=image_ocr_enabled,
            image_ocr_max_chars=image_ocr_max_chars,
            ocr_remaining=ocr_remaining,
            deps=deps,
        )
        return image_code_text, ocr_text, next_remaining
    except Exception as exc:
        _log_processor_fallback("run", exc)
        return "", "", ocr_remaining
    finally:
        if should_close and img is not None:
            try:
                img.close()
            except Exception as exc:
                logger.debug(_PROCESSOR_CLEANUP_LOG_MESSAGE, exc)


def _redaction_kwargs(options: ChunkAssetOptions) -> dict[str, Any]:
    return {
        "pii_anonymize": bool(options.pii_anonymize),
        "pii_mode": str(options.pii_mode or "mask"),
        "pii_mask": str(options.pii_mask or REDACTED_MASK),
        "secrets_redact": bool(options.secrets_redact),
        "secrets_mode": str(options.secrets_mode or "mask"),
        "secrets_mask": str(options.secrets_mask or SECRET_MASK),
    }


def _redact_text(
    *,
    text: str,
    options: ChunkAssetOptions,
    deps: _ChunkAssetDeps,
    meta: dict[str, Any] | None = None,
    pii_key: str | None = None,
    secrets_key: str | None = None,
) -> str:
    if not text:
        return ""
    try:
        redacted, pii_hits, secret_hits = deps.redact_ocr_text(text, **_redaction_kwargs(options))
        if meta is not None and pii_key and pii_hits:
            meta[pii_key] = {str(key): int(value) for key, value in pii_hits.items() if int(value or 0) > 0}
        if meta is not None and secrets_key and secret_hits:
            meta[secrets_key] = {str(key): int(value) for key, value in secret_hits.items() if int(value or 0) > 0}
        return redacted
    except Exception as exc:
        _log_processor_fallback("run", exc)
        if bool(options.pii_anonymize) or bool(options.secrets_redact):
            return (
                str(options.pii_mask or REDACTED_MASK)
                if bool(options.pii_anonymize)
                else str(options.secrets_mask or SECRET_MASK)
            )
        return ""


def _image_understanding(
    *,
    chunk: Document,
    meta: dict[str, Any],
    tenant_id: UUID,
    options: ChunkAssetOptions,
    deps: _ChunkAssetDeps,
    runtime: _ChunkAssetRuntime,
) -> _ImageUnderstandingResult:
    doc_type = meta.get("doc_type_kwd")
    if not isinstance(doc_type, str) or doc_type.strip().lower() != "image":
        return _ImageUnderstandingResult()

    meta.setdefault("chunk_role", "image")
    caption = _derive_caption(
        chunk=chunk,
        meta=meta,
        enabled=bool(options.image_caption_enabled),
        deps=deps,
    )
    image_code_text, ocr_text, runtime.ocr_remaining = _inspect_image(
        meta=meta,
        tenant_id=tenant_id,
        image_ocr_enabled=bool(options.image_ocr_enabled),
        image_ocr_max_chars=int(options.image_ocr_max_chars),
        ocr_remaining=runtime.ocr_remaining,
        deps=deps,
    )
    caption = _redact_text(text=caption, options=options, deps=deps)
    if caption:
        meta["image_caption"] = caption
    ocr_text = _redact_text(
        text=ocr_text,
        options=options,
        deps=deps,
        meta=meta,
        pii_key="image_ocr_pii_hits",
        secrets_key="image_ocr_secrets_hits",
    )
    if ocr_text:
        meta["image_ocr_text"] = ocr_text
        meta["image_ocr_chars"] = len(ocr_text)
    return _ImageUnderstandingResult(caption=caption, ocr_text=ocr_text, image_code_text=image_code_text)


def _populate_content_metadata(
    *,
    meta: dict[str, Any],
    content_norm: str,
    deps: _ChunkAssetDeps,
) -> None:
    meta.setdefault("content_len", len(content_norm.strip()))
    infer_chunk_structure(meta, content_norm)
    try:
        if "chunk_quality" not in meta:
            meta["chunk_quality"] = deps.score_chunk_quality(content_norm, meta=meta)
    except Exception as exc:
        logger.debug(_PROCESSOR_CLEANUP_LOG_MESSAGE, exc)
    try:
        if "chunk_semantic_role" not in meta:
            meta["chunk_semantic_role"] = classify_chunk_semantic_role(content=content_norm, meta=meta)
    except Exception as exc:
        logger.debug(_PROCESSOR_CLEANUP_LOG_MESSAGE, exc)
    try:
        if "chunk_type" not in meta:
            meta["chunk_type"] = classify_chunk_type(content=content_norm, meta=meta)
    except Exception as exc:
        logger.debug(_PROCESSOR_CLEANUP_LOG_MESSAGE, exc)
    if not isinstance(meta.get("content_hash"), str) or not meta["content_hash"].strip():
        meta["content_hash"] = hashlib.sha256(content_norm.strip().encode("utf-8", "ignore")).hexdigest()
        meta.setdefault("content_hash_algo", "sha256")
    if not isinstance(meta.get("simhash64"), str) or not meta["simhash64"].strip():
        try:
            meta["simhash64"] = simhash64_hex(simhash64(content_norm))
            meta.setdefault("simhash_algo", "simhash64_sha1")
        except Exception as exc:
            _log_processor_fallback("run", exc)


def _attach_img_id(
    *,
    meta: dict[str, Any],
    content: str,
    tenant_id: UUID,
    document_id: UUID,
    runtime: _ChunkAssetRuntime,
) -> None:
    img_id = _extract_and_upload_image_to_minio(
        meta,
        tenant_id=str(tenant_id),
        dataset_id=runtime.dataset_id,
        document_id=str(document_id),
    )
    if not img_id:
        img_id = _extract_img_id_from_content(content)
    if not img_id:
        return
    meta["img_id"] = img_id
    normalize_image_metadata(meta)
    runtime.img_ids.append(img_id)


def _emit_base_chunk(
    *,
    chunk: Document,
    content: str,
    meta: dict[str, Any],
    tenant_id: UUID,
    document_id: UUID,
    runtime: _ChunkAssetRuntime,
    deps: _ChunkAssetDeps,
) -> None:
    content_norm = normalize_text(content, normalize_line_endings=True, remove_control_chars=True)
    if content != chunk.page_content:
        for key in _STALE_CHUNK_CONTENT_METADATA_KEYS:
            meta.pop(key, None)
    _populate_content_metadata(meta=meta, content_norm=content_norm, deps=deps)
    _attach_img_id(
        meta=meta,
        content=content,
        tenant_id=tenant_id,
        document_id=document_id,
        runtime=runtime,
    )
    runtime.out_chunks.append(Document(page_content=content, metadata=meta, id=chunk.id))
    runtime.out_idx += 1


def _emit_ocr_chunk(
    *,
    ocr_text: str,
    parent_meta: dict[str, Any],
    parent_idx: int,
    document_id: UUID,
    runtime: _ChunkAssetRuntime,
    deps: _ChunkAssetDeps,
) -> None:
    doc_type = parent_meta.get("doc_type_kwd")
    if not isinstance(doc_type, str) or doc_type.strip().lower() != "image" or not ocr_text:
        return

    ocr_content_norm = normalize_text(ocr_text, normalize_line_endings=True, remove_control_chars=True)
    ocr_norm = ocr_content_norm.strip()
    ocr_hash = hashlib.sha256(ocr_norm.encode("utf-8", "ignore")).hexdigest() if ocr_norm else ""
    if not ocr_hash or ocr_hash in runtime.seen_ocr_hashes:
        return

    runtime.seen_ocr_hashes.add(ocr_hash)
    ocr_meta = dict(parent_meta)
    ocr_meta["chunk_index"] = runtime.out_idx
    ocr_meta["chunk_key"] = f"{str(document_id)}:{runtime.out_idx}"
    ocr_meta["doc_type_kwd"] = "ocr"
    ocr_meta["content_type"] = "ocr"
    ocr_meta["chunk_role"] = "ocr"
    ocr_meta["image_parent_chunk_index"] = parent_idx
    ensure_hierarchy_overlay_metadata(
        ocr_meta,
        document_id=str(document_id),
        chunk_index=runtime.out_idx,
    )
    for key in (
        *_STALE_CHUNK_CONTENT_METADATA_KEYS,
        RETRIEVAL_TEXT_METADATA_KEY,
        RETRIEVAL_DISPLAY_CONTENT_METADATA_KEY,
        "start_char",
        "end_char",
        "rich_metadata_header_applied",
        "retrieval_metadata_prefix_applied",
        "retrieval_metadata_prefix_fields",
        "retrieval_normalization_rules",
    ):
        ocr_meta.pop(key, None)
    ocr_meta["ocr_text_hash"] = ocr_hash
    ocr_meta.setdefault("ocr_text_hash_algo", "sha256")
    _populate_content_metadata(meta=ocr_meta, content_norm=ocr_content_norm, deps=deps)
    runtime.out_chunks.append(Document(page_content=ocr_text, metadata=ocr_meta))
    runtime.out_idx += 1


def _apply_adjacency_metadata(out_chunks: list[Document], *, document_id: UUID) -> None:
    total_out = len(out_chunks)
    for index, doc in enumerate(out_chunks):
        meta = dict(doc.metadata)
        prev_idx = (index - 1) if index > 0 else None
        next_idx = (index + 1) if index < (total_out - 1) else None
        doc_id = str(meta.get("document_id") or document_id)
        meta["prev_chunk_index"] = prev_idx
        meta["next_chunk_index"] = next_idx
        meta["prev_chunk_key"] = f"{doc_id}:{prev_idx}" if prev_idx is not None else None
        meta["next_chunk_key"] = f"{doc_id}:{next_idx}" if next_idx is not None else None
        ensure_hierarchy_overlay_metadata(
            meta,
            document_id=doc_id,
            chunk_index=index,
            total_chunks=total_out,
        )
        doc.metadata = meta
    apply_sequence_hierarchy_metadata(
        [doc.metadata for doc in out_chunks],
        document_id=str(document_id),
        basis="chunk_sequence",
        level="chunk",
    )


def process_chunk_assets(
    *,
    chunks: list[Document],
    tenant_id: UUID,
    document_id: UUID,
    options: ChunkAssetOptions,
) -> ChunkAssetResult:
    deps = _load_deps()
    max_images = max(0, int(options.image_ocr_max_images or 0))
    runtime = _ChunkAssetRuntime(
        dataset_id=options.dataset_id,
        resolved_backend=options.resolved_backend,
        resolved_chunk_strategy=options.resolved_chunk_strategy,
        ocr_remaining=max_images if max_images > 0 else None,
    )
    for chunk in chunks:
        idx = runtime.out_idx
        meta = _base_chunk_metadata(
            chunk=chunk,
            document_id=document_id,
            idx=idx,
            runtime=runtime,
        )
        info = _image_understanding(
            chunk=chunk,
            meta=meta,
            tenant_id=tenant_id,
            options=options,
            deps=deps,
            runtime=runtime,
        )
        content = chunk.page_content
        if info.caption or info.ocr_text or info.image_code_text:
            content = deps.append_image_understanding_text(
                content,
                caption=info.caption,
                ocr_text=info.ocr_text,
                code_text=info.image_code_text,
            )
            for key in (RETRIEVAL_TEXT_METADATA_KEY, RETRIEVAL_DISPLAY_CONTENT_METADATA_KEY):
                text = meta.get(key)
                if isinstance(text, str) and text.strip():
                    meta[key] = deps.append_image_understanding_text(
                        text, caption=info.caption, ocr_text=info.ocr_text, code_text=info.image_code_text
                    )
        _emit_base_chunk(
            chunk=chunk,
            content=content,
            meta=meta,
            tenant_id=tenant_id,
            document_id=document_id,
            runtime=runtime,
            deps=deps,
        )
        _emit_ocr_chunk(
            ocr_text=info.ocr_text,
            parent_meta=meta,
            parent_idx=idx,
            document_id=document_id,
            runtime=runtime,
            deps=deps,
        )

    _apply_adjacency_metadata(runtime.out_chunks, document_id=document_id)
    return ChunkAssetResult(chunks=runtime.out_chunks, img_ids=runtime.img_ids)


__all__ = [
    "chunk_documents",
    "deduplicate_chunks",
    "enrich_inline_assets",
    "govern_documents",
    "normalize_documents",
    "parse_document",
    "process_chunk_assets",
]
