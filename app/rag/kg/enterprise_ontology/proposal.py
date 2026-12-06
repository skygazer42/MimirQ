"""Structured model output for generation and its downloadable schema."""

from pydantic import BaseModel, Field

from app.rag.kg.enterprise_ontology.definition import Name, ObjectDefinition, RelationDefinition, SemanticId


class SuggestedMapping(BaseModel):
    object_type: SemanticId
    asset_id: Name
    columns: dict[SemanticId, Name] = Field(default_factory=dict)


class OntologyProposal(BaseModel):
    object_types: dict[SemanticId, ObjectDefinition]
    relations: dict[SemanticId, RelationDefinition] | None = None
    mappings: list[SuggestedMapping] | None = None
