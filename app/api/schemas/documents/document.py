"""
Document-related Pydantic schemas.
"""

from datetime import datetime
from enum import Enum
from typing import Annotated, Any, Literal
from uuid import UUID

from fastapi import UploadFile
from pydantic import (
    AfterValidator,
    AliasChoices,
    BaseModel,
    ConfigDict,
    Field,
    ValidationInfo,
    field_validator,
    model_validator,
)

from app.api.schemas.base import OrmModel
from app.infrastructure.config import settings
from app.infrastructure.model_policy import reject_retired_provider
from app.rag.ingestion.chunking.capabilities import reject_retired_chunk_strategy
from app.rag.pipeline_plugins.refs import clean_python_plugin_ref
from app.services.documents.pipeline_versions import get_active_pipeline_hash


def _validate_parser_backend(value: str) -> str:
    reject_retired_provider(value, capability="parser")
    return value


def _validate_chunk_strategy(value: str) -> str:
    reject_retired_chunk_strategy(value)
    return value


_ParserBackend = Annotated[str, AfterValidator(_validate_parser_backend)]
_ChunkStrategy = Annotated[str, AfterValidator(_validate_chunk_strategy)]


class DocumentStatusEnum(str, Enum):
    """Document processing status enum for API contract stability."""

    pending = "pending"
    processing = "processing"
    completed = "completed"
    failed = "failed"
    quarantined = "quarantined"
    cancelled = "cancelled"
    deleting = "deleting"


DocumentPublicationStatus = Literal["draft", "published", "deprecated"]
DOCUMENT_PUBLICATION_STATUS_DESCRIPTION = "draft|published|deprecated"


def _normalize_publication_status(value: object) -> str:
    s = str(value or "published").strip().lower()
    if s in {"draft", "published", "deprecated"}:
        return s
    return "published"


def _clean_primitive_params(raw: dict[str, Any] | None, *, label: str) -> dict[str, Any] | None:
    if raw is None:
        return None
    if len(raw) > 30:
        raise ValueError(f"{label} has too many keys (max=30)")

    cleaned: dict[str, Any] = {}
    for key, value in raw.items():
        key = key.strip()
        if not key:
            continue
        if len(key) > 80:
            raise ValueError(f"{label} key too long (max=80)")
        if value is None or isinstance(value, (bool, int, float)):
            cleaned[key] = value
            continue
        if isinstance(value, str):
            if len(value) > 500:
                raise ValueError(f"{label} string value too long (max=500)")
            cleaned[key] = value
            continue
        raise ValueError(f"{label} values must be JSON primitives")
    return cleaned


def _clean_stage_python_plugin_ref(raw: Any, *, field_name: str, expected_stage: str) -> str | None:
    return clean_python_plugin_ref(
        raw,
        field_name=field_name,
        expected_stage=expected_stage,
        invalid_message="python plugin ref must be module:function or plugin:<id>@<version>:<stage>",
        file_path_message="python plugin ref must be an import path or registered plugin ref, not a file path",
    )


def _dedupe_member_ids(raw_members: list[str] | None) -> list[str] | None:
    if raw_members is None:
        return None
    seen: set[str] = set()
    normalized: list[str] = []
    for raw in raw_members:
        member_id = raw.strip()
        if not member_id or member_id in seen:
            continue
        if len(member_id) > 255:
            raise ValueError("partial_member_list member id too long (max=255)")
        seen.add(member_id)
        normalized.append(member_id)
        if len(normalized) >= 200:
            break
    return normalized


def _dedupe_group_ids(raw_groups: list[UUID] | None) -> list[UUID] | None:
    if raw_groups is None:
        return None
    seen: set[UUID] = set()
    normalized: list[UUID] = []
    for group_id in raw_groups:
        if group_id in seen:
            continue
        seen.add(group_id)
        normalized.append(group_id)
        if len(normalized) >= 200:
            break
    return normalized


class GovernanceRegexRule(BaseModel):
    """Declarative regex cleanup rule (no executable code)."""

    pattern: str = Field(min_length=1, max_length=600)
    repl: str = Field(default="", max_length=2000)
    flags: int = Field(default=0, ge=0, le=10_000)


class DocumentPipelineOptions(BaseModel):
    """Per-document pipeline options."""

    model_config = ConfigDict(extra="forbid")

    governance_enabled: bool | None = None
    governance_remove_toc_lines: bool | None = None
    governance_remove_noise_lines: bool | None = None
    governance_unwrap_lines: bool | None = None
    governance_remove_common_lines: bool | None = None
    governance_remove_boilerplate: bool | None = None
    governance_remove_images: str | None = Field(
        default=None,
        description="Image removal mode: none | decorative | all",
    )
    governance_rule_packs: list[str] | None = Field(
        default=None,
        description="Optional named governance rule packs (server-defined presets). Default off.",
        max_length=20,
    )
    governance_regex_rules: list[GovernanceRegexRule] | None = Field(
        default=None,
        description="Additional regex cleanup rules (stored in metadata.pipeline.governance.regex_rules).",
        max_length=60,
    )
    governance_extract_frontmatter: bool | None = Field(
        default=None, description="Extract Markdown YAML frontmatter for metadata enrichment"
    )
    governance_strip_frontmatter: bool | None = Field(
        default=None, description="Strip Markdown YAML frontmatter from content after extraction"
    )
    governance_detect_language: bool | None = Field(
        default=None, description="Detect primary language/script (zh/en/mixed) for metadata enrichment"
    )
    governance_language_min_chars: int | None = Field(
        default=None, ge=0, le=200_000, description="Min alnum/CJK chars before language detection triggers"
    )
    governance_normalize_urls: bool | None = Field(
        default=None, description="Normalize URLs (e.g., strip tracking parameters) for consistency/dedup"
    )
    governance_normalize_urls_strip_tracking: bool | None = Field(
        default=None, description="When normalizing URLs, strip common tracking parameters (utm_*, gclid, fbclid, etc.)"
    )
    governance_drop_duplicate_paragraphs: bool | None = Field(
        default=None, description="Drop paragraphs repeated many times within a document (best-effort)"
    )
    governance_drop_duplicate_paragraphs_min_occurrences: int | None = Field(
        default=None, ge=2, le=100, description="Min repeat occurrences to drop a paragraph"
    )
    governance_drop_duplicate_paragraphs_min_chars: int | None = Field(
        default=None, ge=0, le=50_000, description="Min paragraph chars to consider for dedup"
    )
    governance_drop_duplicate_paragraphs_max_chars: int | None = Field(
        default=None, ge=0, le=200_000, description="Max paragraph chars to consider for dedup (0 disables cap)"
    )
    governance_trim_references: bool | None = Field(
        default=None, description="Trim trailing reference/bibliography sections (best-effort)"
    )
    governance_extract_keywords: bool | None = Field(
        default=None, description="Extract document-level keywords for metadata enrichment (best-effort)"
    )
    governance_keywords_provider: str | None = Field(
        default=None, description="Keyword provider: auto / jieba / jieba_textrank / simple"
    )

    governance_keywords_top_k: int | None = Field(default=None, ge=1, le=100, description="Max keywords to extract")
    governance_keywords_max_chars: int | None = Field(
        default=None, ge=0, le=2_000_000, description="Max chars used for keyword extraction (truncate when exceeded)"
    )
    governance_normalize_tables: bool | None = Field(
        default=None, description="Normalize markdown tables (whitespace/column alignment)"
    )
    governance_strip_code_line_numbers: bool | None = Field(
        default=None, description="Strip leading line numbers inside fenced code blocks"
    )
    governance_pii_anonymize: bool | None = None
    governance_pii_mode: str | None = Field(
        default=None,
        description="PII anonymization mode: mask | token",
    )
    governance_pii_mask: str | None = Field(default=None, description="PII replacement string (mask mode)")
    governance_pii_max_hits: int | None = Field(
        default=None,
        ge=0,
        le=1_000_000,
        description=(
            "Max allowed PII matches per document before drop/quarantine (sum across kinds). None disables gate."
        ),
    )
    governance_llm_auto_tagging_enabled: bool | None = Field(
        default=None,
        description="Enable best-effort LLM document tagging during processor governance enrichment.",
    )
    governance_llm_auto_tagging_max_chars: int | None = Field(default=None, ge=200, le=50_000)
    governance_llm_auto_tagging_max_items: int | None = Field(default=None, ge=1, le=64)
    ingest_pre_poc_scanner_enabled: bool | None = Field(
        default=None,
        description="Enable lightweight Pre-POC quality gate before parser/chunk/index stages.",
    )
    ingest_pre_poc_quality_gate_mode: Literal["off", "warn", "strict"] | None = Field(
        default=None,
        description="Pre-POC quality gate mode: off | warn | strict",
    )
    governance_secrets_redact: bool | None = Field(
        default=None, description="Redact common secrets/tokens (API keys, private keys, bearer tokens)"
    )
    governance_secrets_mode: str | None = Field(default=None, description="Secrets redaction mode: mask | token")
    governance_secrets_mask: str | None = Field(default=None, description="Secrets replacement string (mask mode)")
    governance_secrets_max_hits: int | None = Field(
        default=None,
        ge=0,
        le=1_000_000,
        description=(
            "Max allowed secrets matches per document before drop/quarantine (sum across kinds). None disables gate."
        ),
    )
    governance_max_blank_lines: int | None = Field(default=None, ge=0, le=10, description="Max consecutive blank lines")
    governance_html_xpath: str | None = Field(default=None, description="XPath for HTML extraction (HTML/HTM)")
    governance_drop_outline_only: bool | None = None
    governance_drop_outline_min_content_chars: int | None = Field(
        default=None, ge=0, le=200_000, description="Min content chars before outline filter triggers"
    )
    governance_drop_outline_max_heading_ratio: float | None = Field(
        default=None, ge=0.0, le=1.0, description="Heading-like paragraph ratio threshold"
    )
    governance_drop_low_density: bool | None = None
    governance_drop_low_density_threshold: float | None = Field(
        default=None, ge=0.0, le=1.0, description="Alnum/CJK density threshold"
    )
    governance_quarantine_on_drop: bool | None = Field(
        default=None,
        description="When governance drop filters trigger, mark document as quarantined instead of failed",
    )
    governance_unwrap_max_line_length: int | None = Field(default=None, ge=40, le=400, description="max line length")
    governance_noise_min_chars: int | None = Field(default=None, ge=1, le=20, description="noise min chars")
    governance_noise_ratio_threshold: float | None = Field(
        default=None, ge=0.0, le=1.0, description="noise ratio threshold"
    )
    governance_common_lines_min_docs: int | None = Field(default=None, ge=2, le=50, description="common line min docs")
    governance_common_lines_min_ratio: float | None = Field(
        default=None, ge=0.0, le=1.0, description="common line ratio"
    )
    governance_python_plugin: str | None = Field(
        default=None,
        max_length=240,
        description=(
            "Registered governance plugin ref; legacy module:function refs require "
            "PYTHON_PIPELINE_PLUGIN_ALLOW_PREFIXES."
        ),
    )
    governance_python_params: dict[str, Any] | None = Field(
        default=None,
        description="Small primitive params object passed to the Python governance plugin",
    )
    parse_fallback_enabled: bool | None = Field(
        default=None, description="Retry parsing with an alternative backend when output quality is low (PDF only)"
    )
    parse_fallback_min_content_chars: int | None = Field(
        default=None, ge=0, le=200_000, description="Min alnum/CJK chars to consider parse successful"
    )
    parse_fallback_min_parse_score: float | None = Field(
        default=None, ge=0.0, le=1.0, description="Min parse-quality score before triggering PDF fallback"
    )
    parse_fallback_max_retries: int | None = Field(default=None, ge=0, le=3, description="Max parse fallback retries")
    cross_page_merge_enabled: bool | None = Field(
        default=None, description="Merge cross-page table/list continuations before chunking"
    )
    cross_page_merge_max_page_gap: int | None = Field(
        default=None, ge=1, le=5, description="Maximum page gap allowed for cross-page merging"
    )
    reading_order_enabled: bool | None = Field(
        default=None, description="Track reading-order quality signals for parse scoring and diagnostics"
    )
    parse_cache_enabled: bool | None = Field(
        default=None, description="Enable persisted parse cache keyed by file_sha256 + parser_backend + pipeline_hash"
    )
    parse_cache_ttl_sec: int | None = Field(
        default=None, ge=0, le=31_536_000, description="Persisted parse cache TTL in seconds"
    )
    vlm_correction_enabled: bool | None = Field(
        default=None, description="Enable best-effort VLM parse correction for low-quality PDF pages"
    )
    vlm_correction_min_table_score: float | None = Field(
        default=None, ge=0.0, le=1.0, description="Run VLM correction when table_quality_score is below this threshold"
    )
    vlm_correction_max_pages: int | None = Field(
        default=None, ge=1, le=10, description="Max pages corrected by VLM per document"
    )
    persist_parsed_content: bool | None = Field(
        default=None, description="Persist parsed markdown (raw+clean) into document_parsed_contents"
    )
    persist_parsed_content_max_chars: int | None = Field(
        default=None, ge=0, le=2_000_000, description="Max chars to persist (truncate when exceeded)"
    )
    near_dedup_enabled: bool | None = Field(
        default=None, description="Enable cross-document near-duplicate chunk dropping (SimHash)"
    )
    near_dedup_hamming_threshold: int | None = Field(
        default=None, ge=0, le=64, description="Near-dup Hamming distance threshold"
    )
    near_dedup_max_bucket_size: int | None = Field(
        default=None, ge=8, le=100_000, description="Max bucket size for near-dup index"
    )
    chunk_size: int | None = Field(default=None, ge=50, le=4000, description="Chunk size (tokens or characters)")
    chunk_overlap: int | None = Field(default=None, ge=0, le=1000, description="Overlap size")
    chunk_merge_small_min_chars: int | None = Field(
        default=None,
        ge=0,
        le=10_000,
        description="Optional: merge chunks shorter than this threshold with neighbors (0 disables).",
    )
    chunk_strategy_params: dict[str, Any] | None = Field(
        default=None,
        description=(
            "Chunking strategy parameters (best-effort, strategy-specific). "
            "Only small JSON objects are allowed (primitive values only)."
        ),
    )
    chunk_python_plugin: str | None = Field(
        default=None,
        max_length=240,
        description=(
            "Registered chunk plugin ref; legacy module:function refs require PYTHON_PIPELINE_PLUGIN_ALLOW_PREFIXES."
        ),
    )
    chunk_python_params: dict[str, Any] | None = Field(
        default=None,
        description="Small primitive params object passed to the Python chunking plugin",
    )
    embedding_context_prefix_enabled: bool | None = Field(
        default=None,
        description=(
            "Prefix chunk content with lightweight structural context (e.g. header_path) "
            "before embedding (vector-only)."
        ),
    )
    embedding_contextual_retrieval_enabled: bool | None = Field(
        default=None,
        description=(
            "Inject a short document/section-level context prefix before embedding (vector-only). "
            "Does not change stored chunk content (DB)."
        ),
    )
    embedding_field_aware_enabled: bool | None = Field(
        default=None,
        description=(
            "When enabled, store extra field-aware embeddings (title/heading) alongside body embeddings "
            "to improve recall. Backwards compatible but increases vector write volume."
        ),
    )
    chunk_vector_enabled: bool | None = None
    bm25_index_enabled: bool | None = None
    kg_enabled: bool | None = None
    kg_python_plugin: str | None = Field(
        default=None,
        max_length=240,
        description=(
            "Registered KG plugin ref; legacy module:function refs require PYTHON_PIPELINE_PLUGIN_ALLOW_PREFIXES."
        ),
    )
    kg_python_params: dict[str, Any] | None = Field(
        default=None,
        description="Small primitive params object passed to the Python KG plugin",
    )
    event_vector_enabled: bool | None = None
    entity_vector_enabled: bool | None = None
    # Structured/table ingestion (TAG - Table Augmented Generation).
    # When enabled, supported table-like documents (.csv/.xls/.xlsx) are imported into a per-document
    # SQLite table store and can be queried via SQL / NL-to-SQL (separate endpoints).
    table_store_enabled: bool | None = Field(
        default=None, description="Enable structured table store import for .csv/.xls/.xlsx (TAG)"
    )
    table_store_max_rows: int | None = Field(
        default=None, ge=0, le=5_000_000, description="Max rows to import per table (0 disables cap)"
    )
    table_store_max_cols: int | None = Field(
        default=None, ge=0, le=10_000, description="Max columns to import per table (0 disables cap)"
    )
    table_store_sample_rows: int | None = Field(
        default=None, ge=0, le=200, description="Rows to keep for metadata preview/sample (0 disables)"
    )
    # Auto routing (optional): when enabled, decide per-file whether to use TAG (table_store) or
    # normal parsing+RAG based on size/complexity signals.
    table_store_auto_route: bool | None = Field(
        default=None,
        description="When table_store_enabled=true, auto-route small tables to RAG and large/complex tables to TAG",
    )
    table_store_sidecar_exclusive_routing: bool | None = Field(
        default=None,
        description=(
            "When true, parser-emitted table segments are TAG-sidecar only (excluded from vector/BM25 indexing)."
        ),
    )
    table_store_auto_row_threshold: int | None = Field(
        default=None,
        ge=0,
        le=50_000_000,
        description="In auto-route mode, route to TAG when estimated rows >= threshold (0 disables)",
    )
    table_store_auto_col_threshold: int | None = Field(
        default=None,
        ge=0,
        le=200_000,
        description="In auto-route mode, route to TAG when estimated columns >= threshold (0 disables)",
    )
    table_store_auto_sheet_threshold: int | None = Field(
        default=None,
        ge=0,
        le=200_000,
        description="In auto-route mode, route to TAG when sheet_count >= threshold (0 disables)",
    )
    table_store_auto_file_bytes_threshold: int | None = Field(
        default=None,
        ge=0,
        le=5_000_000_000,
        description="In auto-route mode, route to TAG when file_size bytes >= threshold (0 disables)",
    )

    @field_validator(
        "chunk_strategy_params", "governance_python_params", "chunk_python_params", "kg_python_params", mode="after"
    )
    @classmethod
    def _validate_primitive_params(cls, value: dict[str, Any] | None, info: ValidationInfo) -> dict[str, Any] | None:
        """Keep supplied parameters declarative and small without setting omitted PATCH fields."""
        return _clean_primitive_params(value, label=info.field_name)

    @field_validator("governance_python_plugin", mode="after")
    @classmethod
    def _validate_governance_python_plugin(cls, value: str | None) -> str | None:
        return _clean_stage_python_plugin_ref(
            value,
            field_name="governance_python_plugin",
            expected_stage="governance",
        )

    @field_validator("chunk_python_plugin", mode="after")
    @classmethod
    def _validate_chunk_python_plugin(cls, value: str | None) -> str | None:
        return _clean_stage_python_plugin_ref(
            value,
            field_name="chunk_python_plugin",
            expected_stage="chunk",
        )

    @field_validator("kg_python_plugin", mode="after")
    @classmethod
    def _validate_kg_python_plugin(cls, value: str | None) -> str | None:
        return _clean_stage_python_plugin_ref(
            value,
            field_name="kg_python_plugin",
            expected_stage="kg",
        )


DocumentAccessMode = Literal["inherit", "only_me", "all_team_members", "partial_members"]


class DocumentAccessInfo(BaseModel):
    """Document-level ACL (additional restriction on top of dataset permissions)."""

    mode: DocumentAccessMode = "inherit"
    owner_id: str | None = Field(default=None, max_length=255)
    partial_member_list: list[str] | None = Field(default=None, max_length=200)
    partial_group_list: list[UUID] | None = Field(default=None, max_length=200)


class DocumentAccessUpdateRequest(BaseModel):
    """Update a document's access mode and optional allowlist."""

    mode: DocumentAccessMode = "inherit"
    partial_member_list: list[str] | None = Field(default=None, max_length=200)
    partial_group_list: list[UUID] | None = Field(default=None, max_length=200)

    @model_validator(mode="after")
    def _normalize(self) -> "DocumentAccessUpdateRequest":
        self.partial_member_list = _dedupe_member_ids(self.partial_member_list)
        self.partial_group_list = _dedupe_group_ids(self.partial_group_list)
        if self.mode != "partial_members":
            self.partial_member_list = None
            self.partial_group_list = None
        return self


class DocumentPipelinePatchRequest(BaseModel):
    """
    Patch `documents.metadata.pipeline` (document-level pipeline overrides).

    - When `replace=false` (default), apply only fields provided in `patch`.
      - Any field explicitly set to `null` will clear that override (revert to defaults).
    - When `replace=true`, replace the whole pipeline override with `patch`.
    """

    patch: DocumentPipelineOptions = Field(
        default_factory=DocumentPipelineOptions,
        description="Pipeline patch; null values clear overrides (when field is present).",
    )
    replace: bool = Field(default=False, description="Replace entire pipeline override instead of patching")


class DocumentUserMetadataPatchRequest(BaseModel):
    """
    Patch `documents.metadata.user` (user-editable metadata namespace).

    - When `replace=false` (default), merge keys into existing `metadata.user`.
    - When `replace=true`, replace the whole `metadata.user` object.
    - Any key with value `null` will be removed (merge mode only).
    """

    patch: dict[str, Any] = Field(default_factory=dict, description="User metadata patch; null values remove keys.")
    replace: bool = Field(default=False, description="Replace entire metadata.user instead of merging")


class DocumentBatchUserMetadataPatchRequest(BaseModel):
    """Batch patch for `documents.metadata.user`."""

    document_ids: list[UUID] = Field(min_length=1, max_length=200)
    patch: dict[str, Any] = Field(default_factory=dict)
    replace: bool = False


class DocumentBatchUserMetadataPatchResponse(BaseModel):
    """Batch patch result."""

    updated: int
    not_found: list[UUID] = Field(default_factory=list)
    denied: list[UUID] = Field(default_factory=list)


class DocumentLifecycleMetadata(BaseModel):
    """
    Document lifecycle governance metadata.

    Notes:
    - This is *not* the same as archive/disable lifecycle actions.
    - Keep fields small and PII-minimal (no content).
    """

    lifecycle_owner: str | None = Field(default=None, max_length=255)
    review_due_at: datetime | None = None
    authority_level: int | None = Field(default=None, ge=0, le=100)
    supersedes_document_id: UUID | None = None
    publication_status: DocumentPublicationStatus = Field(
        default="published", description=DOCUMENT_PUBLICATION_STATUS_DESCRIPTION
    )

    @field_validator("publication_status", mode="before")
    @classmethod
    def _coerce_publication_status(cls, v: object) -> str:
        return _normalize_publication_status(v)


class DocumentLifecycleMetadataUpdateRequest(BaseModel):
    """
    Patch lifecycle governance fields for a document.

    Patch semantics:
    - Fields omitted from the payload are left unchanged.
    - Fields present with value `null` are cleared.
    """

    lifecycle_owner: str | None = Field(default=None, max_length=255)
    review_due_at: datetime | None = None
    authority_level: int | None = Field(default=None, ge=0, le=100)
    supersedes_document_id: UUID | None = None
    publication_status: DocumentPublicationStatus = Field(
        default="published", description=DOCUMENT_PUBLICATION_STATUS_DESCRIPTION
    )

    @field_validator("lifecycle_owner", mode="after")
    @classmethod
    def _normalize_lifecycle_owner(cls, value):
        if value is None:
            return None
        owner = value.strip()
        return owner if owner else None


class DocumentBatchLifecycleRequest(BaseModel):
    """Batch document lifecycle update (enable/disable/archive/unarchive)."""

    document_ids: list[UUID] = Field(min_length=1, max_length=200)


class DocumentBatchLifecycleResponse(BaseModel):
    """Batch lifecycle update result."""

    updated: int
    not_found: list[UUID] = Field(default_factory=list)
    denied: list[UUID] = Field(default_factory=list)
    conflicts: list[UUID] = Field(default_factory=list)


class DocumentBatchDeleteRequest(BaseModel):
    """Batch delete documents."""

    document_ids: list[UUID] = Field(min_length=1, max_length=200)


class DocumentBatchDeleteResponse(BaseModel):
    """Batch delete result."""

    deleted: int
    not_found: list[UUID] = Field(default_factory=list)
    denied: list[UUID] = Field(default_factory=list)


class DocumentBatchRetryRequest(BaseModel):
    """Batch retry document ingestion (reprocess)."""

    document_ids: list[UUID] = Field(min_length=1, max_length=200)
    force: bool = False
    skip_if_unchanged: bool = False


class DocumentBatchReingestRequest(BaseModel):
    """
    Batch re-ingest documents (patch pipeline then retry).

    Intended for pipeline version regeneration and index rebuilds:
    - update `documents.metadata.pipeline` overrides (optional)
    - trigger `/documents/{id}/retry` with `force` (default true)
    """

    document_ids: list[UUID] = Field(min_length=1, max_length=200)
    patch: DocumentPipelineOptions = Field(default_factory=DocumentPipelineOptions)
    replace: bool = False
    force: bool = True
    skip_if_unchanged: bool = False


class DocumentBatchRetryResponse(BaseModel):
    """Batch retry result."""

    queued: int
    skipped: int
    not_found: list[UUID] = Field(default_factory=list)
    denied: list[UUID] = Field(default_factory=list)
    conflicts: list[UUID] = Field(default_factory=list)


class DocumentBatchMoveRequest(BaseModel):
    """Batch move documents between datasets (best-effort)."""

    document_ids: list[UUID] = Field(min_length=1, max_length=200)
    target_dataset_id: UUID | None = None


class DocumentBatchMoveResponse(BaseModel):
    """Batch move result."""

    moved: int
    not_found: list[UUID] = Field(default_factory=list)
    denied: list[UUID] = Field(default_factory=list)
    conflicts: list[UUID] = Field(default_factory=list)


class DocumentBatchAccessUpdateRequest(BaseModel):
    """Batch update document-level ACL."""

    document_ids: list[UUID] = Field(min_length=1, max_length=200)
    access: DocumentAccessUpdateRequest


class DocumentBatchAccessUpdateResponse(BaseModel):
    """Batch ACL update result."""

    updated: int
    not_found: list[UUID] = Field(default_factory=list)
    denied: list[UUID] = Field(default_factory=list)


class DocumentDuplicateQuery(BaseModel):
    """Dataset and bounded result sizes for duplicate-document detection."""

    dataset_id: UUID = Field(description="Dataset scope for duplicate detection")
    min_count: int = Field(default=2, ge=2, le=50)
    max_groups: int = Field(default=50, ge=1, le=200)
    max_docs_per_group: int = Field(default=20, ge=1, le=100)


class DuplicateDocumentItem(BaseModel):
    """Document info in a duplicate group (by file_sha256)."""

    id: UUID
    filename: str
    status: str
    dataset_id: UUID | None = None
    created_at: datetime


class DocumentDuplicateGroup(BaseModel):
    file_sha256: str
    count: int
    documents: list[DuplicateDocumentItem] = Field(default_factory=list)


class DocumentDuplicateList(BaseModel):
    total: int
    items: list[DocumentDuplicateGroup] = Field(default_factory=list)


class DocumentChunkSchema(OrmModel):
    """Document chunk."""

    id: UUID
    content: str
    page_number: int | None = None
    start_char: int | None = None
    end_char: int | None = None
    chunk_index: int
    disabled_at: datetime | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None
    metadata: dict[str, Any] = Field(
        default_factory=dict,
        validation_alias=AliasChoices("doc_metadata", "metadata"),
    )
    index_operation: dict[str, Any] | None = None

    @model_validator(mode="after")
    def _populate_index_operation(self) -> "DocumentChunkSchema":
        if self.index_operation is not None:
            return self
        raw = self.metadata.get("index_operation_result")
        if not isinstance(raw, dict):
            return self
        self.index_operation = dict(raw)
        return self


class DocumentChunkUpdateRequest(BaseModel):
    """
    Patch a document chunk.

    Notes:
    - This is used for post-ingest manual chunk editing (no re-parse required).
    - metadata is a patch dict: keys with null values are removed.
    """

    content: str | None = Field(default=None, max_length=200_000)
    page_number: int | None = Field(default=None, ge=0, le=100_000)
    start_char: int | None = Field(default=None, ge=0, le=10_000_000)
    end_char: int | None = Field(default=None, ge=0, le=10_000_000)
    metadata: dict[str, Any] | None = Field(default=None, description="Chunk metadata patch (null values delete keys)")


class DocumentChunkCreateRequest(BaseModel):
    """Create a new chunk (appends to the active pipeline version)."""

    content: str = Field(min_length=1, max_length=200_000)
    page_number: int | None = Field(default=None, ge=0, le=100_000)
    start_char: int | None = Field(default=None, ge=0, le=10_000_000)
    end_char: int | None = Field(default=None, ge=0, le=10_000_000)
    metadata: dict[str, Any] = Field(default_factory=dict)


class DocumentChunkReembedRequest(BaseModel):
    """Re-embed (re-index) selected chunks for a document."""

    chunk_ids: list[UUID] = Field(min_length=1, max_length=200)
    include_disabled: bool = False


class DocumentChunkReembedResponse(BaseModel):
    """Re-embed result."""

    reembedded: int
    not_found: list[UUID] = Field(default_factory=list)
    denied: list[UUID] = Field(default_factory=list)
    conflicts: list[UUID] = Field(default_factory=list)


class GovernanceInfo(BaseModel):
    enabled: bool = False
    documents: int = 0
    changed_documents: int = 0
    rules_applied: int = 0
    dropped_documents: int = 0
    drop_reasons: dict[str, int] = Field(default_factory=dict)


class DocumentDetailQuery(BaseModel):
    """Control whether a document detail includes chunks and which pipeline versions to use."""

    include_chunks: bool = False
    pipeline_hash: str | None = Field(
        default=None,
        max_length=64,
        description="Optional: filter chunks by a specific pipeline_hash version (when include_chunks=true)",
    )
    all_versions: bool = Field(
        default=False,
        description="If true, include chunks across all pipeline versions (debug; when include_chunks=true)",
    )


class DocumentDetail(OrmModel):
    """Document detail."""

    id: UUID
    filename: str
    file_type: str
    file_size: int
    status: DocumentStatusEnum
    processing_progress: int
    current_stage: str | None = None
    failed_stage: str | None = None
    error_code: str | None = None
    processing_attempts: int = 0
    next_retry_at: datetime | None = None
    chunk_count: int
    total_characters: int
    owner_id: str | None = None
    access_mode: DocumentAccessMode | None = None
    publication_status: DocumentPublicationStatus = Field(
        default="published", description=DOCUMENT_PUBLICATION_STATUS_DESCRIPTION
    )
    lifecycle_owner: str | None = None
    review_due_at: datetime | None = None
    authority_level: int | None = None
    supersedes_document_id: UUID | None = None
    archived_at: datetime | None = None
    disabled_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
    processed_at: datetime | None = None
    error_message: str | None = None
    dataset_id: UUID | None = None
    metadata: dict[str, Any] = Field(
        default_factory=dict,
        validation_alias=AliasChoices("doc_metadata", "metadata"),
    )
    governance: GovernanceInfo = Field(default_factory=GovernanceInfo)
    # Stable, UI-facing pipeline provenance snapshot (extracted from metadata).
    pipeline: "DocumentPipelineProvenance | None" = None
    # Avoid accidental lazy-loading on list endpoints: only include chunks when
    # the API handler explicitly sets `chunks_loaded` on the ORM instance.
    chunks: list[DocumentChunkSchema] | None = Field(default=None, validation_alias="chunks_loaded")

    @field_validator("processing_attempts", mode="before")
    @classmethod
    def _coerce_processing_attempts(cls, v: object) -> int:
        if v is None:
            return 0
        try:
            return int(v)
        except (TypeError, ValueError):
            return 0

    @model_validator(mode="after")
    def _populate_governance(self) -> "DocumentDetail":
        meta = self.metadata
        try:
            self.governance = GovernanceInfo(
                enabled=bool(meta.get("governance_enabled") or False),
                documents=int(meta.get("governance_documents") or 0),
                changed_documents=int(meta.get("governance_changed_documents") or 0),
                rules_applied=int(meta.get("governance_rules_applied") or 0),
                dropped_documents=int(meta.get("governance_dropped_documents") or 0),
                drop_reasons=meta.get("governance_drop_reasons")
                if isinstance(meta.get("governance_drop_reasons"), dict)
                else {},
            )
        except (TypeError, ValueError):
            self.governance = GovernanceInfo()

        # Best-effort: attach pipeline provenance for UI/debug; never fail the response.
        self.pipeline = DocumentPipelineProvenance.from_metadata(meta)
        return self

    @field_validator("publication_status", mode="before")
    @classmethod
    def _coerce_detail_publication_status(cls, v: object) -> str:
        return _normalize_publication_status(v)


class ParsedSegment(BaseModel):
    """Document parse preview segment."""

    index: int
    content: str
    page_number: int | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


class DocumentAnalyticsSchema(BaseModel):
    """Lightweight document analytics for UI panels (preview/ingestion)."""

    char_count: int = 0
    line_count: int = 0
    heading_count: int = 0
    page_count: int = 0
    table_count: int = 0
    image_count: int = 0
    block_count: int = 0
    language: str | None = None
    language_confidence: float | None = None
    cjk_chars: int | None = None
    latin_chars: int | None = None


class DocumentAnalyticsBundle(BaseModel):
    """Raw vs cleaned analytics (for governance diff/preview)."""

    raw: DocumentAnalyticsSchema = Field(default_factory=DocumentAnalyticsSchema)
    cleaned: DocumentAnalyticsSchema = Field(default_factory=DocumentAnalyticsSchema)


class PipelineEffectiveSnapshot(BaseModel):
    """Effective pipeline settings persisted on documents (best-effort)."""

    governance_enabled: bool = False
    governance_remove_toc_lines: bool = False
    governance_remove_noise_lines: bool = False
    governance_unwrap_lines: bool = False
    governance_remove_common_lines: bool = False
    governance_unwrap_max_line_length: int = 0
    governance_noise_min_chars: int = 0
    governance_noise_ratio_threshold: float = 0.0
    governance_common_lines_min_docs: int = 0
    governance_common_lines_min_ratio: float = 0.0
    governance_python_plugin: str = ""
    governance_python_params: dict[str, Any] = Field(default_factory=dict)
    chunk_size: int = 0
    chunk_overlap: int = 0
    chunk_merge_small_min_chars: int = 0
    chunk_strategy_params: dict[str, Any] = Field(default_factory=dict)
    chunk_python_plugin: str = ""
    chunk_python_params: dict[str, Any] = Field(default_factory=dict)
    chunk_vector_enabled: bool = False
    bm25_index_enabled: bool = False
    kg_enabled: bool = False
    event_vector_enabled: bool = False
    entity_vector_enabled: bool = False


def _pipeline_effective_from_metadata(meta: dict[str, Any]) -> PipelineEffectiveSnapshot:
    effective_raw = meta.get("pipeline_effective") if isinstance(meta.get("pipeline_effective"), dict) else {}
    try:
        return PipelineEffectiveSnapshot.model_validate(effective_raw)
    except (TypeError, ValueError):
        return PipelineEffectiveSnapshot()


def _governance_rule_packs_from_metadata(meta: dict[str, Any]) -> list[str]:
    raw_rule_packs = meta.get("governance_rule_packs")
    if not isinstance(raw_rule_packs, list):
        return []
    rule_packs: list[str] = []
    for item in raw_rule_packs:
        if not isinstance(item, str):
            continue
        value = item.strip()
        if value:
            rule_packs.append(value[:64])
        if len(rule_packs) >= 20:
            break
    return rule_packs


def _analytics_payload_from_metadata(meta: dict[str, Any]) -> dict[str, Any]:
    raw_analytics = meta.get("document_analytics_raw")
    if isinstance(raw_analytics, dict):
        return raw_analytics
    return {key: meta.get(key) for key in ("page_count", "table_count", "image_count", "block_count") if key in meta}


def _analytics_from_metadata(meta: dict[str, Any]) -> DocumentAnalyticsSchema:
    try:
        return DocumentAnalyticsSchema.model_validate(_analytics_payload_from_metadata(meta))
    except (TypeError, ValueError):
        return DocumentAnalyticsSchema()


def _parsed_text_quality_from_metadata(meta: dict[str, Any]) -> dict[str, Any]:
    text_quality = meta.get("parsed_text_quality")
    if not isinstance(text_quality, dict):
        return {}
    return {str(k): v for k, v in text_quality.items() if k is not None}


class DocumentPipelineProvenance(BaseModel):
    """Stable, UI-facing pipeline provenance snapshot for a document."""

    active_pipeline_hash: str | None = None
    pipeline_hash: str | None = None
    parser_backend: str | None = None
    parser_backend_requested: str | None = None
    chunk_strategy: str | None = None
    chunk_strategy_requested: str | None = None
    governance_enabled: bool = False
    governance_rule_packs: list[str] = Field(default_factory=list)
    pipeline_effective: PipelineEffectiveSnapshot = Field(default_factory=PipelineEffectiveSnapshot)
    analytics_raw: DocumentAnalyticsSchema = Field(default_factory=DocumentAnalyticsSchema)
    parsed_text_quality: dict[str, Any] = Field(default_factory=dict)

    @classmethod
    def from_metadata(cls, meta: dict[str, Any] | None) -> "DocumentPipelineProvenance":
        m = meta if isinstance(meta, dict) else {}
        effective = _pipeline_effective_from_metadata(m)
        governance_enabled = bool(m.get("governance_enabled") or effective.governance_enabled)

        return cls(
            active_pipeline_hash=get_active_pipeline_hash(m),
            pipeline_hash=m.get("pipeline_hash"),
            parser_backend=m.get("parser_backend"),
            parser_backend_requested=m.get("parser_backend_requested"),
            chunk_strategy=m.get("chunk_strategy"),
            chunk_strategy_requested=m.get("chunk_strategy_requested"),
            governance_enabled=governance_enabled,
            governance_rule_packs=_governance_rule_packs_from_metadata(m),
            pipeline_effective=effective,
            analytics_raw=_analytics_from_metadata(m),
            parsed_text_quality=_parsed_text_quality_from_metadata(m),
        )


class DocumentParsePreview(BaseModel):
    """Document parse preview result."""

    filename: str
    file_type: str
    file_size: int
    segments: list[ParsedSegment]
    parser_backend: str
    analytics: DocumentAnalyticsBundle = Field(default_factory=DocumentAnalyticsBundle)


class DocumentParsedContentQuery(BaseModel):
    """Limit the persisted or local text returned by the content endpoint; zero means no character limit."""

    max_chars: int = Field(default=200_000, ge=0, le=2_000_000)


class DocumentParsedContentResponse(BaseModel):
    """Persisted parsed markdown content for a document (best-effort).

    Notes:
    - Prefer persisted parsed content when the ingestion pipeline enables `persist_parsed_content`.
    - Text-like local source files may fall back to original text when parsed content is not cached.
    - The returned markdown is already truncated when persisted (pipeline-controlled), and may be further
      truncated by the API handler via `max_chars` for UI safety.
    """

    document_id: UUID
    available: bool = False
    markdown_content: str = ""
    original_markdown_content: str = ""
    # Best-effort metadata copied from `document.metadata.parsed_content_persisted`.
    persisted_meta: dict[str, Any] = Field(default_factory=dict)
    markdown_truncated: bool = False
    original_markdown_truncated: bool = False
    max_chars: int = Field(default=200_000, ge=0, le=2_000_000)


class ManualChunkCreate(BaseModel):
    """Single chunk entry in a manual chunking request."""

    content: str
    page_number: int | None = None
    start_char: int | None = None
    end_char: int | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


class ManualDocumentCreate(BaseModel):
    """Request to create a document from manual chunks."""

    dataset_id: UUID | None = None
    filename: str
    file_type: str
    file_size: int
    chunks: list[ManualChunkCreate]
    metadata: dict[str, Any] = Field(default_factory=dict)
    pipeline: DocumentPipelineOptions | None = None


class DocumentListQuery(BaseModel):
    """Document-library filters, stable ordering and pagination."""

    skip: int = Field(default=0, ge=0)
    limit: int = Field(default=20, ge=1, le=200)
    status: str | None = None
    lifecycle: Literal["active", "archived", "disabled", "all"] = "active"
    dataset_id: UUID | None = None
    file_type: str | None = Field(default=None, max_length=20)
    owner_id: str | None = Field(default=None, max_length=255)
    q: str | None = Field(default=None, max_length=200)
    source_path_prefix: str | None = Field(default=None, max_length=500)
    order_by: Literal["created_at", "filename", "file_size"] = "created_at"
    order_dir: Literal["asc", "desc"] = "desc"

    @field_validator("file_type", mode="after")
    @classmethod
    def _normalize_file_type(cls, value: str | None) -> str | None:
        return value.strip().lower() if value is not None else None

    @field_validator("owner_id", "q", "source_path_prefix", mode="after")
    @classmethod
    def _strip_filter_values(cls, value: str | None) -> str | None:
        return value.strip() if value is not None else None


class DocumentList(BaseModel):
    """Document list."""

    total: int
    items: list[DocumentDetail]


class IngestDeadLetterItem(OrmModel):
    """Persistent ingest dead-letter item."""

    id: UUID
    document_id: UUID | None = None
    dataset_id: UUID | None = None
    status: str
    failed_stage: str
    error_code: str
    error_message: str | None = None
    source_ref: str | None = None
    original_payload: dict[str, Any] = Field(default_factory=dict)
    retry_count: int = 0
    producer_service: str
    schema_version: str
    first_failed_at: datetime
    last_attempt_at: datetime
    replayed_at: datetime | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None


class IngestDeadLetterListQuery(BaseModel):
    """Filter and paginate the dead-letter records visible to the current account."""

    status: str | None = Field(default="open", max_length=20)
    dataset_id: UUID | None = None
    document_id: UUID | None = None
    error_code: str | None = Field(default=None, max_length=100)
    failed_stage: str | None = Field(default=None, max_length=50)
    skip: int = Field(default=0, ge=0)
    limit: int = Field(default=100, ge=1, le=200)


class IngestDeadLetterList(BaseModel):
    """Paged ingest dead-letter list."""

    total: int
    items: list[IngestDeadLetterItem] = Field(default_factory=list)


class IngestDeadLetterReplayResponse(BaseModel):
    """Dead-letter replay result."""

    dead_letter_id: UUID
    document_id: UUID
    dead_letter_status: str
    document_status: "DocumentStatus"


class DocumentStatsQuery(BaseModel):
    """Dataset, lifecycle and text filters for document-library totals."""

    dataset_id: UUID | None = None
    lifecycle: Literal["active", "archived", "disabled", "all"] = "active"
    file_type: str | None = Field(default=None, max_length=20)
    owner_id: str | None = Field(default=None, max_length=255)
    q: str | None = Field(default=None, max_length=200)

    @field_validator("file_type", mode="after")
    @classmethod
    def _normalize_file_type(cls, value: str | None) -> str | None:
        return value.strip().lower() if value is not None else None

    @field_validator("owner_id", "q", mode="after")
    @classmethod
    def _strip_filter_values(cls, value: str | None) -> str | None:
        return value.strip() if value is not None else None


class DocumentStats(BaseModel):
    """Document stats for knowledge-base dashboards."""

    total: int
    by_status: dict[str, int] = Field(default_factory=dict)
    total_chunks: int = 0
    total_size: int = 0


class DocumentChunkListQuery(BaseModel):
    """Pagination, search and pipeline scope for a document's chunks."""

    skip: int = Field(default=0, ge=0)
    limit: int = Field(default=500, ge=1, le=2000)
    q: str | None = Field(default=None, max_length=200)
    pipeline_hash: str | None = Field(
        default=None, max_length=64, description="Optional: filter by a specific pipeline_hash version"
    )
    all_versions: bool = Field(default=False, description="If true, return chunks across all pipeline versions (debug)")


class DocumentChunkMatchQuery(BaseModel):
    """Substring search and result limit for lightweight chunk navigation."""

    q: str = Field(max_length=200, description="Case-insensitive substring match against chunk content")
    limit: int = Field(default=2000, ge=1, le=5000, description="Max returned matches (may be truncated)")
    pipeline_hash: str | None = Field(
        default=None, max_length=64, description="Optional: filter by a specific pipeline_hash version"
    )
    all_versions: bool = Field(
        default=False, description="If true, return matches across all pipeline versions (debug)"
    )


class DocumentChunkMatch(BaseModel):
    """Lightweight chunk match entry (for search/navigation without loading full content)."""

    id: UUID
    chunk_index: int
    page_number: int | None = None


class DocumentChunkMatchList(BaseModel):
    """Paged (and possibly truncated) chunk match list."""

    total: int
    truncated: bool = False
    items: list[DocumentChunkMatch] = Field(default_factory=list)


class DocumentChunkList(BaseModel):
    """Paged document chunks."""

    total: int
    items: list[DocumentChunkSchema]


class DocumentVersionDiffQuery(BaseModel):
    """Versions and sample size included in a document version comparison."""

    from_pipeline_hash: str = Field(alias="from", max_length=64, description="Source pipeline_hash version (from)")
    to_pipeline_hash: str = Field(alias="to", max_length=64, description="Target pipeline_hash version (to)")
    sample_limit: int = Field(
        default=50, ge=0, le=200, description="Max hash samples included in added_hashes/removed_hashes"
    )


class DocumentVersionInfo(BaseModel):
    """A document processing/version entry (keyed by pipeline_hash)."""

    pipeline_hash: str
    doc_pipeline_key: str
    chunk_count: int = 0
    first_chunk_at: datetime | None = None
    last_chunk_at: datetime | None = None
    active: bool = False


class DocumentVersionList(BaseModel):
    """List document versions (pipeline history)."""

    document_id: UUID
    active_pipeline_hash: str | None = None
    pipeline_hash: str | None = None
    items: list[DocumentVersionInfo] = Field(default_factory=list)


class DocumentVersionDiff(BaseModel):
    """Diff summary between two document pipeline versions (keyed by pipeline_hash)."""

    document_id: UUID
    from_pipeline_hash: str
    to_pipeline_hash: str

    from_chunk_count: int = 0
    to_chunk_count: int = 0
    unchanged_chunks: int = 0
    added_chunks: int = 0
    removed_chunks: int = 0

    # Best-effort hash samples for UI/debug (bounded by `sample_limit` in the API).
    added_hashes: list[str] = Field(default_factory=list)
    removed_hashes: list[str] = Field(default_factory=list)

    # Best-effort per-version provenance snapshots (when recorded during ingest).
    from_provenance: dict[str, Any] | None = None
    to_provenance: dict[str, Any] | None = None
    changed_transforms: list[str] = Field(
        default_factory=list,
        description="Transform step ids whose transform hash differs between from/to.",
    )


class DocumentRetryQuery(BaseModel):
    """Controls for retrying a document without changing the persisted pipeline by default."""

    force: bool = False
    skip_if_unchanged: bool = False
    parser_backend: _ParserBackend | None = None


class DocumentStatus(OrmModel):
    """Document processing status."""

    id: UUID
    status: DocumentStatusEnum
    processing_progress: int
    current_stage: str | None = None
    failed_stage: str | None = None
    error_code: str | None = None
    processing_attempts: int = 0
    next_retry_at: datetime | None = None
    error_message: str | None = None


# ============ Chunk preview schemas ============


class ChunkPreviewQuery(BaseModel):
    """Query controls; strategy-dependent range failures retain the API's 400 boundary."""

    model_config = ConfigDict(extra="ignore")

    chunk_size: int = 1000
    chunk_overlap: int = 200
    include_original_text: bool = True
    include_review_signals: bool = False
    include_chunks: bool = True
    original_text_max_chars: int = 100000
    max_chunks: int = 0
    use_parse_cache: bool = True


class ChunkPreviewFormFields(BaseModel):
    """Shared form fields for uploaded and cached chunk previews."""

    model_config = ConfigDict(extra="ignore")

    parser_backend: _ParserBackend = settings.DEFAULT_PARSER_BACKEND
    chunk_strategy: _ChunkStrategy = Field(default=settings.DEFAULT_CHUNK_STRATEGY, validate_default=True)
    child_ratio: float | None = None
    min_child_size: int | None = None
    separator_preset: str | None = None
    separator: str | None = None
    keep_separator: bool | None = None
    separator_max_chunk_size: int | None = None
    dataset_id: str | None = None
    pipeline: str | None = None
    governance_enabled: bool | None = None
    governance_remove_toc_lines: bool | None = None
    governance_remove_noise_lines: bool | None = None
    governance_unwrap_lines: bool | None = None
    governance_remove_common_lines: bool | None = None
    governance_unwrap_max_line_length: int | None = None
    governance_noise_min_chars: int | None = None
    governance_noise_ratio_threshold: float | None = None
    governance_common_lines_min_docs: int | None = None
    governance_common_lines_min_ratio: float | None = None

    @model_validator(mode="before")
    @classmethod
    def omit_empty_form_values(cls, data: Any) -> Any:
        # Individual FastAPI Form fields use their default for an exact empty string.
        if isinstance(data, dict):
            return {key: value for key, value in data.items() if value != ""}
        return data


class ChunkPreviewUploadForm(ChunkPreviewFormFields):
    file: UploadFile


class ChunkPreviewByShaForm(ChunkPreviewFormFields):
    file_sha256: str
    file_type: str | None = None
    filename: str | None = None
    file_size: int | None = None


class ChunkPreviewParams(BaseModel):
    """Chunk preview parameters."""

    # Note: for langchain_token strategy this is interpreted as tokens; otherwise chars.
    chunk_size: int = Field(default=1000, ge=50, le=4000, description="Chunk size")
    chunk_overlap: int = Field(default=200, ge=0, le=1000, description="Overlap size")
    unit: str = Field(default="chars", description="chunk_size/chunk_overlap unit: chars | tokens")
    strategy_params: dict[str, Any] = Field(
        default_factory=dict,
        description="Best-effort strategy-specific params for reproducibility (e.g. separator/parent_child).",
    )


class ChunkPreviewItem(BaseModel):
    """Chunk preview item."""

    index: int
    content: str
    length: int
    hierarchy_basis: str | None = None
    # Approximate token count for UI display/stats (token-mode uses tiktoken when available).
    tokens_est: int | None = None
    start_index: int  # Start position in original text.
    end_index: int  # End position in original text.
    page_number: int | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


class ChunkPreviewHistogramBin(BaseModel):
    """
    Lightweight histogram bin for chunk length distribution.

    Note: Uses `min/max` instead of `from/to` to keep the payload stable and
    self-describing across units (chars/tokens).
    """

    label: str
    min: int | None = None
    max: int | None = None
    count: int = 0


class ChunkPreviewStats(BaseModel):
    """Lightweight aggregate stats for UI (computed on returned chunks)."""

    unit: Literal["chars", "tokens"] = "chars"
    count: int = 0
    total: int = 0
    min: int = 0
    max: int = 0
    avg: int = 0
    median: int = 0
    p10: int = 0
    p90: int = 0
    p95: int = 0
    total_tokens_est: int = 0
    short_count: int = 0
    duplicate_count: int = 0
    # Coverage signals (chars-based; uses start/end indices).
    sum_chunk_chars: int = 0
    covered_chars: int = 0
    coverage_ratio: float = 0.0
    overlap_waste_ratio: float = 0.0
    gap_count: int = 0
    largest_gap: int = 0
    histogram: list[ChunkPreviewHistogramBin] = Field(default_factory=list)


class ChunkPreviewQualityReason(BaseModel):
    """Structured quality gate reason (stable code + human-readable message)."""

    code: str = Field(min_length=1, max_length=80)
    severity: Literal["info", "warning", "error"] = "warning"
    message: str = Field(min_length=1, max_length=200)
    meta: dict[str, Any] = Field(default_factory=dict)


class ChunkPreviewQualityGate(BaseModel):
    """Best-effort quality gate for enterprise tuning (heuristics)."""

    grade: Literal["pass", "warn", "fail"] = "pass"
    reasons: list[str] = Field(default_factory=list)
    reason_items: list[ChunkPreviewQualityReason] = Field(default_factory=list)


class ChunkPreviewRecommendationPatch(BaseModel):
    """Structured, actionable recommendation (best-effort)."""

    target: Literal["preview", "pipeline", "perf"] = "preview"
    id: str = Field(min_length=1, max_length=80)
    title: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=400)
    patch: dict[str, Any] = Field(default_factory=dict, description="Patch object; shape depends on target.")


class ChunkPreviewReviewSignals(BaseModel):
    """Optional per-chunk review signals for enterprise tuning/auditing."""

    basis: Literal["all", "child"] = "all"
    short_indices: list[int] = Field(default_factory=list)
    duplicate_indices: list[int] = Field(default_factory=list)
    gap_indices: list[int] = Field(default_factory=list)
    overlap_indices: list[int] = Field(default_factory=list)
    # Optional details (best-effort; keys are chunk indices).
    gap_before_by_index: dict[int, int] = Field(default_factory=dict)
    overlap_prev_by_index: dict[int, int] = Field(default_factory=dict)


class ChunkPreviewResponse(BaseModel):
    """Chunk preview response."""

    filename: str
    file_type: str
    file_size: int
    # SHA256 of the uploaded file content (for client-side correlation / caching).
    file_sha256: str | None = None
    # Best-effort parse cache signals (server-side, per-process).
    parse_cache_hit: bool = False
    parse_cache_age_ms: int | None = None
    # Server-side elapsed time (best-effort; excludes network).
    preview_duration_ms: int | None = None
    # Optional stage timings (best-effort; excludes network).
    upload_duration_ms: int | None = None
    parse_duration_ms: int | None = None
    governance_duration_ms: int | None = None
    chunking_duration_ms: int | None = None
    stats_duration_ms: int | None = None
    total_chunks: int
    # When max_chunks is used, the API may truncate returned chunks; this keeps the original count.
    total_chunks_full: int = 0
    chunks_truncated: bool = False
    chunks_max_count: int = 0
    total_characters: int
    params: ChunkPreviewParams
    chunks: list[ChunkPreviewItem]
    stats: ChunkPreviewStats | None = None
    # Optional token-based stats derived from `tokens_est` per chunk.
    # This mirrors ingest-time documents.metadata["chunking_stats_tokens"] shape and is
    # useful for auto-tune tooling without returning full chunks.
    chunking_stats_tokens: dict[str, Any] | None = None
    # When using chunk_strategy=auto, return the most common selected strategy (best-effort).
    auto_selected_strategy: str | None = None
    # Non-fatal warnings for UI (e.g. ignored overlap for separator strategy).
    warnings: list[str] = Field(default_factory=list)
    # Optional per-chunk review signals (gated by include_review_signals).
    review_signals: ChunkPreviewReviewSignals | None = None
    # Best-effort quality gate and actionable recommendations.
    quality_gate: ChunkPreviewQualityGate | None = None
    recommendations: list[str] = Field(default_factory=list)
    recommendation_patches: list[ChunkPreviewRecommendationPatch] = Field(default_factory=list)
    # Original text for frontend highlighting.
    original_text: str | None = None
    # If original_text contains PDF position tags (e.g. @@page\tl\tr\tt\tb##), provide a cleaned version for UI display.
    original_text_cleaned: str | None = None
    # Best-effort metadata for UI (whether original_text was omitted due to size limit).
    original_text_included: bool = False
    original_text_truncated: bool = False
    original_text_max_chars: int = 100000
    parser_backend: str
    chunk_strategy: str


# ============ Batch upload schemas ============


class BatchFileInfo(BaseModel):
    """Batch upload file info."""

    name: str = Field(description="Filename")
    data_id: str = Field(description="Custom data ID for file identification")


class BatchUploadRequest(BaseModel):
    """Batch request for upload URLs."""

    files: list[BatchFileInfo] = Field(max_length=200, description="File list, max 200 files")


class BatchUploadResponse(BaseModel):
    """Batch response for upload URLs."""

    batch_id: str = Field(description="Batch ID")
    file_urls: list[str] = Field(description="Upload URL list")
    files: list[BatchFileInfo] = Field(description="File info list")
    message: str = "Upload URLs generated. Please upload files within 24 hours."


class BatchTaskStatus(BaseModel):
    """Batch task status."""

    batch_id: str
    status: str = Field(description="Task status: pending, processing, completed, failed")
    total_files: int
    completed_files: int
    failed_files: int
    progress: int = Field(ge=0, le=100, description="Progress percentage")
    result_url: str | None = None
    error: str | None = None


# ============ Batch file upload (multiple files per request) schemas ============


class DocumentBatchUploadSuccess(BaseModel):
    """Single file result for successful batch upload (lightweight response)."""

    document_id: UUID
    filename: str
    status: str
    # Optional directory-preserving upload key (e.g. folder/sub/file.pdf). Used by the UI to
    # correlate results when multiple files share the same basename.
    source_path: str | None = None


class DocumentBatchUploadFailure(BaseModel):
    """Single file result for failed batch upload."""

    filename: str
    error: str
    source_path: str | None = None


class DocumentBatchUploadResponse(BaseModel):
    """Batch upload endpoint response."""

    total: int
    successful_count: int
    failed_count: int
    successful: list[DocumentBatchUploadSuccess] = Field(default_factory=list)
    failed: list[DocumentBatchUploadFailure] = Field(default_factory=list)
    precheck_scan_run_id: UUID | None = None


# Resolve forward references (DocumentDetail.pipeline -> DocumentPipelineProvenance).
DocumentDetail.model_rebuild()
