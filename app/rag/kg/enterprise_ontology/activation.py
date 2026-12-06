"""Dataset pointers to immutable ontology versions."""

from dataclasses import dataclass
from datetime import UTC, datetime
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.models.datasets.records import Dataset
from app.models.knowledge_graph.enterprise_ontology import (
    EnterpriseOntology,
    EnterpriseOntologyDataset,
    EnterpriseOntologyVersion,
)
from app.rag.kg.enterprise_ontology.documents import dataset_evidence_coverage, require_dataset_evidence
from app.services.datasets.management import assert_dataset_writable


@dataclass(frozen=True, slots=True)
class DatasetOntologyStatus:
    dataset_id: UUID
    version_id: UUID | None
    ontology_id: UUID | None
    ontology: str | None
    version_number: int | None
    published_document_count: int
    prepared_document_count: int
    updated_at: datetime | None


def get_dataset_ontology_status(db: Session, *, tenant_id: UUID, dataset_id: UUID) -> DatasetOntologyStatus:
    binding = db.execute(
        select(
            EnterpriseOntologyDataset.version_id,
            EnterpriseOntology.id,
            EnterpriseOntology.code,
            EnterpriseOntologyVersion.number,
            EnterpriseOntologyDataset.updated_at,
        )
        .select_from(EnterpriseOntologyDataset)
        .join(EnterpriseOntologyVersion, EnterpriseOntologyDataset.version_id == EnterpriseOntologyVersion.id)
        .join(EnterpriseOntology, EnterpriseOntologyVersion.ontology_id == EnterpriseOntology.id)
        .where(
            EnterpriseOntologyDataset.tenant_id == tenant_id,
            EnterpriseOntologyDataset.dataset_id == dataset_id,
            EnterpriseOntology.tenant_id == tenant_id,
        )
    ).one_or_none()
    version_id, ontology_id, ontology, version_number, updated_at = binding or (None, None, None, None, None)
    published, prepared = dataset_evidence_coverage(
        db, tenant_id=tenant_id, dataset_id=dataset_id, version_id=version_id
    )
    return DatasetOntologyStatus(
        dataset_id=dataset_id,
        version_id=version_id,
        ontology_id=ontology_id,
        ontology=ontology,
        version_number=version_number,
        published_document_count=published,
        prepared_document_count=prepared,
        updated_at=updated_at,
    )


def clear_dataset_version(db: Session, dataset: Dataset, *, account_id: str) -> None:
    assert_dataset_writable(db, dataset, account_id)
    db.scalar(
        select(Dataset.id).where(Dataset.id == dataset.id, Dataset.tenant_id == dataset.tenant_id).with_for_update()
    )
    db.execute(
        delete(EnterpriseOntologyDataset).where(
            EnterpriseOntologyDataset.dataset_id == dataset.id,
            EnterpriseOntologyDataset.tenant_id == dataset.tenant_id,
        )
    )
    db.commit()


def active_version_id(db: Session, tenant_id: UUID, dataset_id: UUID) -> UUID | None:
    return db.scalar(
        select(EnterpriseOntologyDataset.version_id).where(
            EnterpriseOntologyDataset.tenant_id == tenant_id, EnterpriseOntologyDataset.dataset_id == dataset_id
        )
    )


def published_version(db: Session, tenant_id: UUID, version_id: UUID) -> EnterpriseOntologyVersion | None:
    return db.scalar(
        select(EnterpriseOntologyVersion)
        .join(EnterpriseOntology, EnterpriseOntology.id == EnterpriseOntologyVersion.ontology_id)
        .where(EnterpriseOntology.tenant_id == tenant_id, EnterpriseOntologyVersion.id == version_id)
    )


def switch_dataset_version(
    db: Session,
    dataset: Dataset,
    workspace: EnterpriseOntology,
    version: EnterpriseOntologyVersion,
    *,
    account_id: str,
) -> EnterpriseOntologyDataset:
    if dataset.tenant_id != workspace.tenant_id or version.ontology_id != workspace.id:
        raise HTTPException(status_code=409, detail="Ontology version is outside this dataset's tenant")
    locked = db.scalar(
        select(Dataset.id).where(Dataset.id == dataset.id, Dataset.tenant_id == workspace.tenant_id).with_for_update()
    )
    if locked is None:
        raise HTTPException(status_code=409, detail="Dataset is unavailable")
    require_dataset_evidence(
        db, tenant_id=dataset.tenant_id, dataset_id=dataset.id, version_id=version.id, account_id=account_id
    )
    row = db.get(EnterpriseOntologyDataset, dataset.id, populate_existing=True)
    if row is None:
        row = EnterpriseOntologyDataset(dataset_id=dataset.id, tenant_id=dataset.tenant_id)
        db.add(row)
    row.version_id = version.id
    row.updated_by = account_id
    row.updated_at = datetime.now(UTC)
    db.commit()
    db.refresh(row)
    return row
